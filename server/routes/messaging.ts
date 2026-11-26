import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db';
import { AuthenticatedRequest, requireAuth } from '../auth';
import { createAndEmitNotification, emitToConversation, getOnlineUserIds } from '../ws';

export const messagingRouter = Router();

function assertConversationMember(conversationId: string, userId: string): { role: string } | null {
  const row = db
    .prepare(`SELECT role FROM conversation_members WHERE conversation_id = ? AND user_id = ?`)
    .get(conversationId, userId) as { role: string } | undefined;
  return row || null;
}

messagingRouter.get('/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const onlineSet = new Set(getOnlineUserIds());

  const rows = db
    .prepare(
      `SELECT c.*, cm.role as my_role, cm.last_read_at,
              (SELECT COUNT(*) FROM messages m
               WHERE m.conversation_id = c.id AND m.is_deleted = 0
                 AND m.sender_id <> ? AND m.created_at > cm.last_read_at) as unread_count
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id
       WHERE cm.user_id = ?
       ORDER BY c.last_message_at DESC`
    )
    .all(userId, userId) as any[];

  const getMembers = db.prepare(
    `SELECT cm.user_id, cm.role, p.username, p.full_name, p.avatar_url, p.country
     FROM conversation_members cm JOIN profiles p ON p.id = cm.user_id
     WHERE cm.conversation_id = ?`
  );
  const getLastMessage = db.prepare(
    `SELECT m.id, m.content, m.message_type, m.created_at, m.sender_id, p.username as sender_username
     FROM messages m JOIN profiles p ON p.id = m.sender_id
     WHERE m.conversation_id = ? AND m.is_deleted = 0
     ORDER BY m.created_at DESC LIMIT 1`
  );

  const conversations = rows.map((c) => {
    const members = (getMembers.all(c.id) as any[]).map((m) => ({
      ...m,
      is_online: onlineSet.has(m.user_id),
    }));
    const lastMessage = getLastMessage.get(c.id) || null;
    const other = !c.is_group ? members.find((m) => m.user_id !== userId) : null;
    return {
      ...c,
      is_group: Boolean(c.is_group),
      display_name: c.is_group ? c.name : other?.full_name || 'Direct Conversation',
      display_avatar: c.is_group ? c.avatar_url : other?.avatar_url || null,
      other_user: other || null,
      members,
      last_message: lastMessage,
    };
  });

  res.json({ conversations });
});

messagingRouter.post('/conversations/direct', requireAuth, (req: AuthenticatedRequest, res) => {
  const targetUserId = String(req.body?.targetUserId || '');
  if (!targetUserId || targetUserId === req.user!.id) {
    res.status(400).json({ error: 'Select another developer to message.' });
    return;
  }

  const target = db
    .prepare(`SELECT id, account_status FROM profiles WHERE id = ?`)
    .get(targetUserId) as { id: string; account_status: string } | undefined;
  if (!target || target.account_status !== 'active') {
    res.status(404).json({ error: 'Developer not found.' });
    return;
  }

  // Find existing 1-on-1 conversation
  const existing = db
    .prepare(
      `SELECT c.id FROM conversations c
       JOIN conversation_members m1 ON m1.conversation_id = c.id AND m1.user_id = ?
       JOIN conversation_members m2 ON m2.conversation_id = c.id AND m2.user_id = ?
       WHERE c.is_group = 0 AND c.community_id IS NULL
       LIMIT 1`
    )
    .get(req.user!.id, targetUserId) as { id: string } | undefined;

  if (existing) {
    res.json({ conversationId: existing.id });
    return;
  }

  const convId = crypto.randomUUID();
  db.transaction(() => {
    db.prepare(`INSERT INTO conversations (id, is_group, created_by) VALUES (?, 0, ?)`).run(convId, req.user!.id);
    db.prepare(`INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, 'admin')`).run(
      convId,
      req.user!.id
    );
    db.prepare(`INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, 'member')`).run(
      convId,
      targetUserId
    );
  })();

  res.status(201).json({ conversationId: convId });
});

messagingRouter.post('/conversations/group', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, description = '', avatar_url = '', memberIds = [] } = req.body || {};
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Group name must be at least 2 characters.' });
    return;
  }
  const uniqueMembers = Array.from(new Set(Array.isArray(memberIds) ? memberIds.map(String) : [])).filter(
    (id) => id !== req.user!.id
  );
  const convId = crypto.randomUUID();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO conversations (id, is_group, name, description, avatar_url, created_by) VALUES (?, 1, ?, ?, ?, ?)`
    ).run(
      convId,
      cleanName.slice(0, 100),
      String(description || '').slice(0, 300),
      typeof avatar_url === 'string' && avatar_url.startsWith('/uploads/') ? avatar_url : '',
      req.user!.id
    );
    db.prepare(`INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, 'admin')`).run(
      convId,
      req.user!.id
    );
    const ins = db.prepare(`INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, 'member')`);
    for (const uid of uniqueMembers.slice(0, 50)) {
      ins.run(convId, uid);
    }
  })();

  for (const uid of uniqueMembers) {
    createAndEmitNotification({
      userId: uid,
      actorId: req.user!.id,
      type: 'group_invite',
      title: 'Added to group chat',
      message: `${req.user!.full_name} added you to "${cleanName}"`,
      linkUrl: '/messages',
    });
  }

  res.status(201).json({ conversationId: convId });
});

messagingRouter.patch('/conversations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const membership = assertConversationMember(String(req.params.id), req.user!.id);
  if (!membership || membership.role !== 'admin') {
    res.status(403).json({ error: 'Only group administrators can update group settings.' });
    return;
  }
  const { name, description, avatar_url } = req.body || {};
  db.prepare(
    `UPDATE conversations SET
      name = COALESCE(NULLIF(?, ''), name),
      description = COALESCE(?, description),
      avatar_url = COALESCE(?, avatar_url)
     WHERE id = ? AND is_group = 1`
  ).run(
    name ? String(name).trim().slice(0, 100) : '',
    description !== undefined ? String(description).slice(0, 300) : null,
    typeof avatar_url === 'string' && avatar_url.startsWith('/uploads/') ? avatar_url : null,
    req.params.id
  );
  res.json({ success: true });
});

messagingRouter.post('/conversations/:id/members', requireAuth, (req: AuthenticatedRequest, res) => {
  const membership = assertConversationMember(String(req.params.id), req.user!.id);
  if (!membership || membership.role !== 'admin') {
    res.status(403).json({ error: 'Group admin permission required.' });
    return;
  }
  const targetUserId = String(req.body?.userId || '');
  if (!targetUserId) {
    res.status(400).json({ error: 'User ID required.' });
    return;
  }
  db.prepare(`INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, 'member')`).run(
    req.params.id,
    targetUserId
  );
  res.json({ success: true });
});

messagingRouter.patch('/conversations/:id/members/:userId/role', requireAuth, (req: AuthenticatedRequest, res) => {
  const membership = assertConversationMember(String(req.params.id), req.user!.id);
  if (!membership || membership.role !== 'admin') {
    res.status(403).json({ error: 'Group admin permission required.' });
    return;
  }
  const role = req.body?.role === 'admin' ? 'admin' : 'member';
  db.prepare(`UPDATE conversation_members SET role = ? WHERE conversation_id = ? AND user_id = ?`).run(
    role,
    req.params.id,
    req.params.userId
  );
  res.json({ success: true });
});

messagingRouter.delete('/conversations/:id/members/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
  const membership = assertConversationMember(String(req.params.id), req.user!.id);
  if (!membership || (membership.role !== 'admin' && req.params.userId !== req.user!.id)) {
    res.status(403).json({ error: 'Not authorized to remove this participant.' });
    return;
  }
  db.prepare(`DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?`).run(
    req.params.id,
    req.params.userId
  );
  res.json({ success: true });
});

messagingRouter.get('/conversations/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const convId = String(req.params.id);
  const membership = assertConversationMember(convId, req.user!.id);
  if (!membership) {
    res.status(403).json({ error: 'Access denied: you are not a participant in this conversation.' });
    return;
  }

  db.prepare(`UPDATE conversation_members SET last_read_at = datetime('now') WHERE conversation_id = ? AND user_id = ?`).run(
    convId,
    req.user!.id
  );

  const messages = db
    .prepare(
      `SELECT m.*, p.username as sender_username, p.full_name as sender_name, p.avatar_url as sender_avatar,
              rm.content as reply_content, rp.full_name as reply_sender_name
       FROM messages m
       JOIN profiles p ON p.id = m.sender_id
       LEFT JOIN messages rm ON rm.id = m.reply_to_id
       LEFT JOIN profiles rp ON rp.id = rm.sender_id
       WHERE m.conversation_id = ? AND m.is_deleted = 0
       ORDER BY m.created_at ASC
       LIMIT 200`
    )
    .all(convId) as any[];

  const getAtt = db.prepare(`SELECT * FROM message_attachments WHERE message_id = ?`);
  const getReads = db.prepare(`SELECT user_id, read_at FROM message_reads WHERE message_id = ?`);

  const hydrated = messages.map((m) => ({
    ...m,
    attachments: getAtt.all(m.id),
    reads: getReads.all(m.id),
  }));

  // Mark latest message read & broadcast read receipt
  const lastMsg = messages[messages.length - 1];
  if (lastMsg && lastMsg.sender_id !== req.user!.id) {
    db.prepare(`INSERT OR IGNORE INTO message_reads (message_id, user_id) VALUES (?, ?)`).run(lastMsg.id, req.user!.id);
    emitToConversation(convId, 'message:read', {
      conversationId: convId,
      messageId: lastMsg.id,
      userId: req.user!.id,
    }, req.user!.id);
  }

  const sharedFiles = db
    .prepare(
      `SELECT ma.*, m.created_at, p.full_name as sender_name
       FROM message_attachments ma
       JOIN messages m ON m.id = ma.message_id
       JOIN profiles p ON p.id = m.sender_id
       WHERE m.conversation_id = ? AND m.is_deleted = 0
       ORDER BY m.created_at DESC`
    )
    .all(convId);

  res.json({ messages: hydrated, sharedFiles });
});

messagingRouter.post('/conversations/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const convId = String(req.params.id);
  const membership = assertConversationMember(convId, req.user!.id);
  if (!membership) {
    res.status(403).json({ error: 'Access denied: you cannot post to a conversation you do not belong to.' });
    return;
  }

  const { content = '', message_type = 'text', code_language = '', reply_to_id = null, attachments = [] } = req.body || {};
  const cleanContent = String(content || '').trim();
  const hasAtt = Array.isArray(attachments) && attachments.length > 0;
  if (!cleanContent && !hasAtt) {
    res.status(400).json({ error: 'Message content or attachment is required.' });
    return;
  }

  const validType = ['text', 'image', 'file', 'code'].includes(String(message_type)) ? String(message_type) : 'text';
  const msgId = crypto.randomUUID();

  db.transaction(() => {
    db.prepare(
      `INSERT INTO messages (id, conversation_id, sender_id, reply_to_id, message_type, content, code_language)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(msgId, convId, req.user!.id, reply_to_id ? String(reply_to_id) : null, validType, cleanContent || 'Shared an attachment', String(code_language || ''));

    if (Array.isArray(attachments)) {
      const insAtt = db.prepare(
        `INSERT INTO message_attachments (id, message_id, file_url, file_name, file_type, file_size) VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const a of attachments.slice(0, 5)) {
        if (a && typeof a.url === 'string' && a.url.startsWith('/uploads/')) {
          insAtt.run(crypto.randomUUID(), msgId, a.url, String(a.name || 'file'), String(a.type || 'application/octet-stream'), Number(a.size || 0));
        }
      }
    }

    db.prepare(`UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?`).run(convId);
    db.prepare(`UPDATE conversation_members SET last_read_at = datetime('now') WHERE conversation_id = ? AND user_id = ?`).run(
      convId,
      req.user!.id
    );
  })();

  const created = db
    .prepare(
      `SELECT m.*, p.username as sender_username, p.full_name as sender_name, p.avatar_url as sender_avatar,
              rm.content as reply_content, rp.full_name as reply_sender_name
       FROM messages m
       JOIN profiles p ON p.id = m.sender_id
       LEFT JOIN messages rm ON rm.id = m.reply_to_id
       LEFT JOIN profiles rp ON rp.id = rm.sender_id
       WHERE m.id = ?`
    )
    .get(msgId) as any;

  const fullMsg = {
    ...created,
    attachments: db.prepare(`SELECT * FROM message_attachments WHERE message_id = ?`).all(msgId),
    reads: [],
  };

  emitToConversation(convId, 'message:new', fullMsg);

  // Send notification to other members
  const conv = db.prepare(`SELECT is_group, name FROM conversations WHERE id = ?`).get(convId) as { is_group: number; name: string };
  const others = db
    .prepare(`SELECT user_id FROM conversation_members WHERE conversation_id = ? AND user_id <> ?`)
    .all(convId, req.user!.id) as { user_id: string }[];
  for (const o of others) {
    createAndEmitNotification({
      userId: o.user_id,
      actorId: req.user!.id,
      type: conv.is_group ? 'group_message' : 'private_message',
      title: conv.is_group ? `New message in ${conv.name}` : `Message from ${req.user!.full_name}`,
      message: cleanContent.slice(0, 80) || 'Sent an attachment',
      linkUrl: '/messages',
    });
  }

  res.status(201).json({ message: fullMsg });
});

messagingRouter.delete('/messages/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const msg = db.prepare(`SELECT id, conversation_id, sender_id FROM messages WHERE id = ?`).get(req.params.id) as
    | { id: string; conversation_id: string; sender_id: string }
    | undefined;
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  if (msg.sender_id !== req.user!.id && !req.user!.roles.includes('super_admin')) {
    res.status(403).json({ error: 'You can only delete your own messages.' });
    return;
  }
  db.prepare(`UPDATE messages SET is_deleted = 1 WHERE id = ?`).run(msg.id);
  emitToConversation(msg.conversation_id, 'message:deleted', { conversationId: msg.conversation_id, messageId: msg.id });
  res.json({ success: true });
});

// ============================================================================
// NOTIFICATIONS
// ============================================================================
messagingRouter.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const items = db
    .prepare(
      `SELECT n.*, p.username as actor_username, p.full_name as actor_name, p.avatar_url as actor_avatar
       FROM notifications n
       LEFT JOIN profiles p ON p.id = n.actor_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC
       LIMIT 80`
    )
    .all(req.user!.id)
    .map((n: any) => ({ ...n, is_read: Boolean(n.is_read) }));

  const unreadCount = (
    db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0`).get(req.user!.id) as { c: number }
  ).c;

  res.json({ notifications: items, unreadCount });
});

messagingRouter.patch('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(req.params.id, req.user!.id);
  res.json({ success: true });
});

messagingRouter.post('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.id);
  res.json({ success: true });
});

messagingRouter.delete('/notifications/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare(`DELETE FROM notifications WHERE id = ? AND user_id = ?`).run(req.params.id, req.user!.id);
  res.json({ success: true });
});

messagingRouter.patch('/notification-preferences', requireAuth, (req: AuthenticatedRequest, res) => {
  const p = req.body || {};
  db.prepare(
    `INSERT INTO notification_preferences (
      user_id, in_app_follows, in_app_likes, in_app_comments, in_app_messages, in_app_answers, in_app_announcements, email_digest
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      in_app_follows = excluded.in_app_follows,
      in_app_likes = excluded.in_app_likes,
      in_app_comments = excluded.in_app_comments,
      in_app_messages = excluded.in_app_messages,
      in_app_answers = excluded.in_app_answers,
      in_app_announcements = excluded.in_app_announcements,
      email_digest = excluded.email_digest`
  ).run(
    req.user!.id,
    p.in_app_follows === false ? 0 : 1,
    p.in_app_likes === false ? 0 : 1,
    p.in_app_comments === false ? 0 : 1,
    p.in_app_messages === false ? 0 : 1,
    p.in_app_answers === false ? 0 : 1,
    p.in_app_announcements === false ? 0 : 1,
    p.email_digest === true ? 1 : 0
  );
  res.json({ success: true });
});
