import type { Server as HttpServer, IncomingMessage } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { db } from './db';
import { parseCookieHeader, SESSION_COOKIE_NAME, verifySessionToken, getUserWithRoles } from './auth';

interface ClientMeta {
  userId: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  ws: WebSocket;
}

const clientsByUser = new Map<string, Set<ClientMeta>>();

export function getOnlineUserIds(): string[] {
  return Array.from(clientsByUser.keys());
}

function sendJson(ws: WebSocket, event: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ event, payload }));
  }
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  const sockets = clientsByUser.get(userId);
  if (!sockets) return;
  for (const client of sockets) {
    sendJson(client.ws, event, payload);
  }
}

export function emitToConversation(conversationId: string, event: string, payload: unknown, excludeUserId?: string): void {
  const members = db
    .prepare(`SELECT user_id FROM conversation_members WHERE conversation_id = ?`)
    .all(conversationId) as { user_id: string }[];
  for (const m of members) {
    if (excludeUserId && m.user_id === excludeUserId) continue;
    emitToUser(m.user_id, event, payload);
  }
}

export function broadcastAll(event: string, payload: unknown): void {
  for (const sockets of clientsByUser.values()) {
    for (const client of sockets) {
      sendJson(client.ws, event, payload);
    }
  }
}

export function broadcastPresence(): void {
  broadcastAll('presence:update', { onlineUserIds: getOnlineUserIds() });
}

export function createAndEmitNotification(params: {
  userId: string;
  actorId?: string | null;
  type: string;
  title: string;
  message: string;
  linkUrl?: string;
}): void {
  if (params.actorId && params.actorId === params.userId) return;
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO notifications (id, user_id, actor_id, type, title, message, link_url)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, params.userId, params.actorId || null, params.type, params.title, params.message, params.linkUrl || '');

  const row = db
    .prepare(
      `SELECT n.*, p.username as actor_username, p.full_name as actor_name, p.avatar_url as actor_avatar
       FROM notifications n
       LEFT JOIN profiles p ON p.id = n.actor_id
       WHERE n.id = ?`
    )
    .get(id);

  if (row) {
    emitToUser(params.userId, 'notification:new', row);
  }
}

export function setupWebSocketServer(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const queryToken = url.searchParams.get('token');
    const cookies = parseCookieHeader(req.headers.cookie);
    const token = queryToken || cookies[SESSION_COOKIE_NAME];

    if (!token) {
      ws.close(4001, 'Authentication required');
      return;
    }

    const userId = verifySessionToken(token);
    if (!userId) {
      ws.close(4001, 'Invalid session');
      return;
    }

    const user = getUserWithRoles(userId);
    if (!user || user.account_status !== 'active') {
      ws.close(4003, 'Unauthorized');
      return;
    }

    const meta: ClientMeta = {
      userId: user.id,
      username: user.username,
      fullName: user.full_name,
      avatarUrl: user.avatar_url,
      ws,
    };

    if (!clientsByUser.has(user.id)) {
      clientsByUser.set(user.id, new Set());
    }
    clientsByUser.get(user.id)!.add(meta);

    sendJson(ws, 'presence:init', { onlineUserIds: getOnlineUserIds() });
    broadcastPresence();

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { event?: string; payload?: Record<string, unknown> };
        if (!msg.event || !msg.payload) return;

        if (msg.event === 'typing:start' || msg.event === 'typing:stop') {
          const conversationId = String(msg.payload.conversationId || '');
          if (!conversationId) return;
          const isMember = db
            .prepare(`SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?`)
            .get(conversationId, user.id);
          if (!isMember) return;
          emitToConversation(
            conversationId,
            msg.event,
            {
              conversationId,
              userId: user.id,
              username: user.username,
              fullName: user.full_name,
            },
            user.id
          );
        }

        if (msg.event === 'ping') {
          sendJson(ws, 'pong', { ts: Date.now() });
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      const set = clientsByUser.get(user.id);
      if (set) {
        set.delete(meta);
        if (set.size === 0) {
          clientsByUser.delete(user.id);
        }
      }
      broadcastPresence();
    });
  });

  return wss;
}
