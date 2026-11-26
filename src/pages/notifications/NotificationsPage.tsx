import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/common/EmptyState';
import type { NotificationItem } from '../../types';

export function NotificationsPage() {
  const { setUnreadNotifications, subscribeWs } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setItems(res.notifications);
      setUnreadNotifications(res.unreadCount);
    } catch {}
    setLoading(false);
  }, [setUnreadNotifications]);

  useEffect(() => {
    load();
    return subscribeWs((event, payload) => {
      if (event === 'notification:new') {
        setItems((prev) => [payload, ...prev]);
      }
    });
  }, [load, subscribeWs]);

  const markRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadNotifications((c) => Math.max(0, c - 1));
  };

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadNotifications(0);
  };

  const remove = async (id: string, wasRead: boolean) => {
    await apiRequest(`/api/notifications/${id}`, { method: 'DELETE' });
    setItems((prev) => prev.filter((n) => n.id !== id));
    if (!wasRead) setUnreadNotifications((c) => Math.max(0, c - 1));
  };

  return (
    <AppShell title="Notifications">
      <div className="max-w-3xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-500">Live updates for followers, replies, messages, answers, and announcements.</p>
          {items.some((n) => !n.is_read) && (
            <button
              type="button"
              onClick={markAllRead}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all as read
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-40 rounded-xl bg-white dark:bg-[#111520] animate-pulse" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="You are all caught up"
            description="Notifications for new followers, comments, messages, and Q&A answers will appear here in real time."
          />
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/[0.08] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520]">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 sm:p-4 flex items-start justify-between gap-3 sm:gap-4 ${
                  !n.is_read ? 'bg-violet-600/5' : ''
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-violet-500 shrink-0" />}
                    <p className="text-sm font-semibold break-words">{n.title}</p>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 break-words">{n.message}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="tabular-nums">{new Date(n.created_at + 'Z').toLocaleString()}</span>
                    {n.link_url && (
                      <Link to={n.link_url} className="text-violet-600 dark:text-violet-400 hover:underline">
                        Open
                      </Link>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      title="Mark as read"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(n.id, n.is_read)}
                    title="Delete notification"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
