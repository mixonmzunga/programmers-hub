import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';

type AdminTab =
  | 'dashboard'
  | 'users'
  | 'roles'
  | 'posts'
  | 'comments'
  | 'projects'
  | 'communities'
  | 'questions'
  | 'opportunities'
  | 'resources'
  | 'reports'
  | 'announcements'
  | 'notifications'
  | 'analytics'
  | 'audit_logs'
  | 'settings';

const ADMIN_MODULES: { id: AdminTab; label: string; superOnly?: boolean }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'users', label: 'User Management' },
  { id: 'roles', label: 'Roles & Permissions', superOnly: true },
  { id: 'posts', label: 'Post Management' },
  { id: 'comments', label: 'Comment Management' },
  { id: 'projects', label: 'Project Management' },
  { id: 'communities', label: 'Community Management' },
  { id: 'questions', label: 'Question Management' },
  { id: 'opportunities', label: 'Opportunity Management' },
  { id: 'resources', label: 'Resource Management' },
  { id: 'reports', label: 'Reports & Moderation' },
  { id: 'announcements', label: 'Announcements', superOnly: true },
  { id: 'notifications', label: 'Notifications Management', superOnly: true },
  { id: 'analytics', label: 'Analytics' },
  { id: 'audit_logs', label: 'Audit Logs', superOnly: true },
  { id: 'settings', label: 'Platform Settings', superOnly: true },
];

export function AdminPage() {
  const { user, notifyToast, refreshUser } = useAuth();
  const [status, setStatus] = useState<{
    isSuperAdmin: boolean;
    isModerator: boolean;
    hasEnvPasscode: boolean;
    hasClaimedAdmin: boolean;
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [claimError, setClaimError] = useState('');

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [reports, setReports] = useState<any[]>([]);
  const [content, setContent] = useState<any>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({});

  const [annForm, setAnnForm] = useState({ title: '', body: '', priority: 'normal', notify_all: true });

  const loadStatus = useCallback(async () => {
    try {
      const res = await apiRequest<any>('/api/admin/status');
      setStatus(res);
    } catch {}
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const isAuthorized = status?.isSuperAdmin || status?.isModerator;

  const loadAdminData = useCallback(async () => {
    if (!isAuthorized) return;
    try {
      const [ov, usr, rpt, cnt, ann] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest(`/api/admin/users?q=${encodeURIComponent(userSearch)}`),
        apiRequest('/api/admin/reports'),
        apiRequest('/api/admin/content'),
        apiRequest('/api/admin/announcements'),
      ]);
      setOverview(ov);
      setUsers(usr.users);
      setReports(rpt.reports);
      setContent(cnt);
      setAnnouncements(ann.announcements);

      if (status?.isSuperAdmin) {
        const [logs, sets] = await Promise.all([
          apiRequest('/api/admin/audit-logs'),
          apiRequest('/api/admin/settings'),
        ]);
        setAuditLogs(logs.logs);
        setSettings(sets.settings);
      }
    } catch {}
  }, [isAuthorized, status?.isSuperAdmin, userSearch]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleClaimOrUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError('');
    try {
      await apiRequest('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setPasscode('');
      await refreshUser();
      await loadStatus();
      notifyToast('success', 'Administrator permissions verified.');
    } catch (err: any) {
      setClaimError(err.message);
    }
  };

  const updateUserStatus = async (userId: string, nextStatus: string) => {
    await apiRequest(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus, reason: `Updated to ${nextStatus} via Admin Panel` }),
    });
    notifyToast('success', `User status set to ${nextStatus}.`);
    loadAdminData();
  };

  const updateUserRole = async (userId: string, role: string) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      notifyToast('success', `Role updated to ${role}.`);
      loadAdminData();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const reviewReport = async (id: string, nextStatus: string, note: string) => {
    await apiRequest(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus, resolution_note: note }),
    });
    notifyToast('success', `Report marked ${nextStatus}.`);
    loadAdminData();
  };

  const removeContent = async (type: string, id: string) => {
    await apiRequest(`/api/admin/content/${type}/${id}`, { method: 'DELETE' });
    notifyToast('success', `${type} removed.`);
    loadAdminData();
  };

  const toggleFeatureProject = async (id: string) => {
    await apiRequest(`/api/admin/projects/${id}/feature`, { method: 'POST' });
    loadAdminData();
  };

  const approveResource = async (id: string, nextStatus: 'approved' | 'rejected') => {
    await apiRequest(`/api/admin/resources/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    loadAdminData();
  };

  const publishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/announcements', { method: 'POST', body: JSON.stringify(annForm) });
      setAnnForm({ title: '', body: '', priority: 'normal', notify_all: true });
      notifyToast('success', 'Platform announcement published.');
      loadAdminData();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(settings) });
    notifyToast('success', 'Platform settings updated.');
  };

  if (!status) {
    return (
      <AppShell title="Administration">
        <div className="h-48 rounded-xl bg-white dark:bg-[#111520] animate-pulse" />
      </AppShell>
    );
  }

  if (!isAuthorized) {
    return (
      <AppShell title="Administration Access">
        <div className="max-w-md mx-auto rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-violet-400">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              {!status.hasEnvPasscode && !status.hasClaimedAdmin
                ? 'First-Run Super Admin Setup'
                : 'Administrator Verification'}
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {!status.hasEnvPasscode && !status.hasClaimedAdmin
              ? `No super administrator is configured yet. Signed in as @${user?.username}, set a secure administrator passcode (8+ chars) to claim initial governance.`
              : 'Enter the server administrator passcode to authorize administrative access for your account.'}
          </p>
          {claimError && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-400">
              {claimError}
            </div>
          )}
          <form onSubmit={handleClaimOrUnlock} className="space-y-3">
            <input
              type="password"
              required
              minLength={8}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Administrator passcode (min 8 chars)"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              {!status.hasEnvPasscode && !status.hasClaimedAdmin ? 'Claim Super Admin' : 'Verify & Unlock'}
            </button>
          </form>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Administration Panel">
      <div className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-4 sm:gap-6 items-start">
        {/* Module Navigation */}
        <aside className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-1.5 lg:p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible max-w-full">
          {ADMIN_MODULES.filter((m) => !m.superOnly || status.isSuperAdmin).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTab(m.id)}
              className={`whitespace-nowrap shrink-0 lg:w-full text-left rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                tab === m.id
                  ? 'bg-violet-600/15 text-violet-600 dark:text-violet-400'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {m.label}
            </button>
          ))}
        </aside>

        {/* Active Module Content */}
        <div className="min-w-0 space-y-5">
          {tab === 'dashboard' && overview && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                {[
                  ['Registered Users', overview.stats.totalUsers],
                  ['Active (7d)', overview.stats.activeUsers],
                  ['New Signups (7d)', overview.stats.newRegistrations],
                  ['Total Posts', overview.stats.totalPosts],
                  ['Total Projects', overview.stats.totalProjects],
                  ['Communities', overview.stats.totalCommunities],
                  ['Questions', overview.stats.totalQuestions],
                  ['Reports', overview.stats.reportedContent],
                  ['Pending Moderation', overview.stats.pendingModeration],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4">
                    <p className="text-xl font-display font-bold tabular-nums">{val}</p>
                    <p className="text-xs text-slate-500 mt-1">{label}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
                <h3 className="text-sm font-display font-semibold">Recent Platform Activity</h3>
                <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                  {overview.recentActivity.map((a: any) => (
                    <div key={a.id} className="py-2.5 flex justify-between gap-4">
                      <span>
                        <span className="font-semibold">@{a.actor_username || 'system'}</span> · {a.action} ({a.entity_type})
                      </span>
                      <span className="text-slate-500 tabular-nums shrink-0">{a.created_at}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {(tab === 'users' || tab === 'roles') && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-display font-semibold">
                  {tab === 'roles' ? 'Roles & Permissions Management' : 'User Management'}
                </h3>
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search users..."
                  className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-1.5 text-xs"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-white/10 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Developer</th>
                      <th className="py-2 pr-3">Country</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold">{u.full_name}</p>
                          <p className="text-slate-500">@{u.username} · {u.email}</p>
                        </td>
                        <td className="py-2.5 pr-3">{u.country}</td>
                        <td className="py-2.5 pr-3">
                          {status.isSuperAdmin && u.id !== user?.id ? (
                            <select
                              value={u.roles[0] || 'member'}
                              onChange={(e) => updateUserRole(u.id, e.target.value)}
                              className="rounded border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-2 py-1 text-xs"
                            >
                              <option value="member">member</option>
                              <option value="moderator">moderator</option>
                              <option value="super_admin">super_admin</option>
                            </select>
                          ) : (
                            <span>{u.roles.join(', ')}</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 capitalize">{u.account_status}</td>
                        <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                          {u.id !== user?.id && (
                            <>
                              {u.account_status !== 'active' ? (
                                <button
                                  type="button"
                                  onClick={() => updateUserStatus(u.id, 'active')}
                                  className="text-emerald-600 dark:text-emerald-400 hover:underline"
                                >
                                  Restore
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => updateUserStatus(u.id, 'suspended')}
                                    className="text-amber-600 dark:text-amber-400 hover:underline"
                                  >
                                    Suspend
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateUserStatus(u.id, 'banned')}
                                    className="text-red-600 dark:text-red-400 hover:underline"
                                  >
                                    Ban
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-4">
              <h3 className="text-base font-display font-semibold">Reports & Content Moderation</h3>
              {reports.length === 0 ? (
                <p className="text-xs text-slate-500">No reports filed.</p>
              ) : (
                <div className="space-y-3">
                  {reports.map((r) => (
                    <div key={r.id} className="rounded-lg border border-slate-200 dark:border-white/10 p-4 text-xs space-y-2">
                      <div className="flex justify-between">
                        <span className="font-semibold">
                          {r.target_type} · {r.reason}
                        </span>
                        <span className="capitalize text-amber-600 dark:text-amber-400">{r.status}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">Reported by @{r.reporter_username}: {r.details || 'No extra notes'}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => reviewReport(r.id, 'investigating', 'Under moderator review')}
                          className="rounded border border-slate-300 dark:border-white/15 px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-white/5"
                        >
                          Investigate
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewReport(r.id, 'resolved', 'Action taken')}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-white"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewReport(r.id, 'dismissed', 'No violation found')}
                          className="rounded border border-slate-300 dark:border-white/15 px-2.5 py-1 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'posts' && content && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Post Management</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {content.posts.map((p: any) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{p.title || p.content.slice(0, 70)}</p>
                      <p className="text-slate-500">@{p.author_username} · {p.category} · {p.is_deleted ? 'Removed' : 'Active'}</p>
                    </div>
                    {!p.is_deleted && (
                      <button type="button" onClick={() => removeContent('post', p.id)} className="text-red-500 dark:text-red-400 shrink-0">
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'comments' && content && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Comment Management</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {content.comments.map((c: any) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-4">
                    <p className="truncate">@{c.author_username}: {c.content}</p>
                    {!c.is_deleted && (
                      <button type="button" onClick={() => removeContent('comment', c.id)} className="text-red-500 dark:text-red-400 shrink-0">
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'projects' && content && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Project Management</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {content.projects.map((pr: any) => (
                  <div key={pr.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold">{pr.title}</p>
                      <p className="text-slate-500">@{pr.owner_username} · {pr.category} · {pr.status}</p>
                    </div>
                    <div className="flex gap-3">
                      <button type="button" onClick={() => toggleFeatureProject(pr.id)} className="text-violet-600 dark:text-violet-400">
                        {pr.is_featured ? 'Unfeature' : 'Feature'}
                      </button>
                      <button type="button" onClick={() => removeContent('project', pr.id)} className="text-red-500 dark:text-red-400">
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'communities' && content && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Community Management</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {content.communities.map((c: any) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold">{c.name}</p>
                      <p className="text-slate-500">{c.category} · {c.visibility} · {c.members_count} members</p>
                    </div>
                    <button type="button" onClick={() => removeContent('community', c.id)} className="text-red-500 dark:text-red-400">
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'questions' && content && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Question Management</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {content.questions.map((q: any) => (
                  <div key={q.id} className="py-2.5 flex items-center justify-between gap-4">
                    <p className="font-semibold">{q.title} (@{q.author_username})</p>
                    <button type="button" onClick={() => removeContent('question', q.id)} className="text-red-500 dark:text-red-400">
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'opportunities' && content && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Opportunity Management</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {content.opportunities.map((o: any) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold">{o.title} · {o.organization}</p>
                      <p className="text-slate-500">{o.opportunity_type} · @{o.publisher_username}</p>
                    </div>
                    {Boolean(o.is_active) && (
                      <button type="button" onClick={() => removeContent('opportunity', o.id)} className="text-red-500 dark:text-red-400">
                        Deactivate
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'resources' && content && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Resource Management</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {content.resources.map((r: any) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold">{r.title}</p>
                      <p className="text-slate-500">{r.category_name} · {r.resource_type} · {r.status}</p>
                    </div>
                    <div className="flex gap-3">
                      <button type="button" onClick={() => approveResource(r.id, 'approved')} className="text-emerald-600 dark:text-emerald-400">
                        Approve
                      </button>
                      <button type="button" onClick={() => approveResource(r.id, 'rejected')} className="text-red-500 dark:text-red-400">
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(tab === 'announcements' || tab === 'notifications') && (
            <div className="space-y-5">
              <form onSubmit={publishAnnouncement} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
                <h3 className="text-base font-display font-semibold">Publish Platform Announcement & Broadcast Notification</h3>
                <input
                  type="text"
                  required
                  value={annForm.title}
                  onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                  placeholder="Announcement title"
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  value={annForm.body}
                  onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
                  placeholder="Message body..."
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
                />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={annForm.notify_all}
                      onChange={(e) => setAnnForm({ ...annForm, notify_all: e.target.checked })}
                    />
                    <span>Send real-time notification to all active members</span>
                  </label>
                  <button type="submit" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 self-start sm:self-auto">
                    Broadcast
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
                <h4 className="text-sm font-semibold">Active Announcements</h4>
                {announcements.map((a) => (
                  <div key={a.id} className="flex items-start justify-between gap-4 border-t border-slate-200 dark:border-white/[0.06] pt-3 text-xs">
                    <div>
                      <p className="font-semibold">{a.title}</p>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5">{a.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                        loadAdminData();
                      }}
                      className="text-red-500 dark:text-red-400 shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'analytics' && overview && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-4">
              <h3 className="text-base font-display font-semibold">Developer Distribution by Country</h3>
              <div className="space-y-2 text-xs">
                {overview.analyticsByCountry.map((row: any) => (
                  <div key={row.country} className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] py-2">
                    <span>{row.country}</span>
                    <span className="font-mono tabular-nums font-semibold">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'audit_logs' && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-5 space-y-3">
              <h3 className="text-base font-display font-semibold">Immutable Security Audit Logs</h3>
              <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs font-mono">
                {auditLogs.map((l) => (
                  <div key={l.id} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                    <span className="break-all">
                      @{l.actor_username || 'system'} · {l.action} · {l.entity_type}:{l.entity_id}
                    </span>
                    <span className="text-slate-500 tabular-nums shrink-0">{l.created_at}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={saveSettings} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-4">
              <h3 className="text-base font-display font-semibold">Platform Configuration</h3>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Platform Name</label>
                <input
                  type="text"
                  value={settings.site_name || ''}
                  onChange={(e) => setSettings({ ...settings, site_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Tagline</label>
                <input
                  type="text"
                  value={settings.tagline || ''}
                  onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center justify-between text-sm">
                <span>Allow new public registrations</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.registration_open)}
                  onChange={(e) => setSettings({ ...settings, registration_open: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between text-sm">
                <span>Require moderator approval for submitted resources</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.require_resource_moderation)}
                  onChange={(e) => setSettings({ ...settings, require_resource_moderation: e.target.checked })}
                />
              </label>
              <button type="submit" className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white">
                Save Configuration
              </button>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}
