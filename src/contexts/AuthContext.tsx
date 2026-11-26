import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, getMemoryToken, setMemoryToken } from '../services/api';
import type { NotificationItem, UserProfile } from '../types';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

type WsEventHandler = (event: string, payload: any) => void;

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  onlineUserIds: Set<string>;
  unreadNotifications: number;
  setUnreadNotifications: React.Dispatch<React.SetStateAction<number>>;
  toasts: ToastMessage[];
  notifyToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  refreshUser: () => Promise<void>;
  setAuthSession: (user: UserProfile | null, token?: string | null) => void;
  logout: () => Promise<void>;
  subscribeWs: (handler: WsEventHandler) => () => void;
  sendWs: (event: string, payload: Record<string, unknown>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const wsHandlersRef = useRef<Set<WsEventHandler>>(new Set());

  const notifyToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-4), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (user) {
        apiRequest('/api/settings', {
          method: 'PATCH',
          body: JSON.stringify({ theme: next }),
        }).catch(() => {});
      }
      return next;
    });
  }, [user]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: UserProfile | null; token: string | null }>('/api/auth/me');
      if (data.token) setMemoryToken(data.token);
      setUser(data.user);
      if (data.user?.settings?.theme) {
        setTheme(data.user.settings.theme);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setAuthSession = useCallback((nextUser: UserProfile | null, token?: string | null) => {
    if (token !== undefined) setMemoryToken(token);
    setUser(nextUser);
    if (nextUser?.settings?.theme) {
      setTheme(nextUser.settings.theme);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {}
    setMemoryToken(null);
    setUser(null);
    setUnreadNotifications(0);
    wsRef.current?.close();
    wsRef.current = null;
  }, []);

  const subscribeWs = useCallback((handler: WsEventHandler) => {
    wsHandlersRef.current.add(handler);
    return () => {
      wsHandlersRef.current.delete(handler);
    };
  }, []);

  const sendWs = useCallback((event: string, payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event, payload }));
    }
  }, []);

  // Load initial unread notifications & maintain WebSocket connection when logged in
  useEffect(() => {
    if (!user) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    apiRequest<{ unreadCount: number }>('/api/notifications')
      .then((res) => setUnreadNotifications(res.unreadCount))
      .catch(() => {});

    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByCleanup) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getMemoryToken();
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws${qs}`);
      wsRef.current = ws;

      ws.onmessage = (e) => {
        try {
          const { event, payload } = JSON.parse(e.data) as { event: string; payload: any };
          if (event === 'presence:init' || event === 'presence:update') {
            setOnlineUserIds(new Set(payload.onlineUserIds || []));
          } else if (event === 'notification:new') {
            const n = payload as NotificationItem;
            setUnreadNotifications((c) => c + 1);
            notifyToast('info', `${n.title}: ${n.message}`);
          }
          for (const handler of wsHandlersRef.current) {
            handler(event, payload);
          }
        } catch {}
      };

      ws.onclose = () => {
        if (!closedByCleanup) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [user?.id, notifyToast]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        theme,
        toggleTheme,
        onlineUserIds,
        unreadNotifications,
        setUnreadNotifications,
        toasts,
        notifyToast,
        dismissToast,
        refreshUser,
        setAuthSession,
        logout,
        subscribeWs,
        sendWs,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
