import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Lock, MessageSquare, Plus, Search, Shield, Users, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { Avatar } from '../../components/common/Avatar';
import { CodeBlock } from '../../components/common/CodeBlock';
import { EmptyState } from '../../components/common/EmptyState';
import type { CommunityItem } from '../../types';

export function CommunitiesPage() {
  const { slug } = useParams<{ slug?: string }>();
  if (slug) return <CommunityDetailView slug={slug} />;
  return <CommunitiesDirectoryView />;
}

function CommunitiesDirectoryView() {
  const { user, notifyToast } = useAuth();
  const navigate = useNavigate();
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: 'Web Development',
    visibility: 'public',
    rules: 'Be respectful\nShare reproducible code\nNo spam',
  });

  const load = useCallback(async () => {
    const p = new URLSearchParams({ q: search, category });
    const res = await apiRequest<{ communities: CommunityItem[] }>(`/api/communities?${p.toString()}`);
    setCommunities(res.communities);
  }, [search, category]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleJoin = async (comm: CommunityItem) => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    try {
      const res = await apiRequest<{ status: 'pending' | 'approved' | null }>(`/api/communities/${comm.id}/join`, {
        method: 'POST',
      });
      setCommunities((prev) =>
        prev.map((c) =>
          c.id === comm.id
            ? {
                ...c,
                my_status: res.status,
                members_count:
                  res.status === 'approved'
                    ? c.members_count + 1
                    : res.status === null && c.my_status === 'approved'
                    ? Math.max(0, c.members_count - 1)
                    : c.members_count,
              }
            : c
        )
      );
      if (res.status === 'pending') notifyToast('info', 'Membership request sent for approval.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ slug: string }>('/api/communities', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          rules: form.rules.split('\n').map((r) => r.trim()).filter(Boolean),
        }),
      });
      setCreateOpen(false);
      notifyToast('success', 'Community created!');
      navigate(`/communities/${res.slug}`);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const categories = ['All', 'Regional Hub', 'Web Development', 'Backend Development', 'Frontend Development', 'Mobile Development', 'Artificial Intelligence', 'Cybersecurity', 'Database Management', 'UI/UX Design'];

  return (
    <AppShell title="Programming Communities">
      <div className="space-y-5">
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="flex flex-col sm:flex-row flex-1 gap-3 min-w-0">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search communities..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full sm:w-auto rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Community</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {communities.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{c.category}</span>
                  {c.visibility === 'private' && (
                    <span className="inline-flex items-center gap-1 text-amber-400">
                      <Lock className="h-3 w-3" /> Private
                    </span>
                  )}
                </div>
                <Link
                  to={`/communities/${c.slug}`}
                  className="mt-1.5 block text-base font-display font-semibold text-slate-900 dark:text-white hover:text-violet-400"
                >
                  {c.name}
                </Link>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-3">
                  {c.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 tabular-nums">{c.members_count} members</span>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/communities/${c.slug}`}
                    className="rounded-lg border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleJoin(c)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      c.my_status === 'approved'
                        ? 'border border-slate-300 dark:border-white/15 text-slate-500'
                        : c.my_status === 'pending'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-violet-600 text-white hover:bg-violet-500'
                    }`}
                  >
                    {c.my_status === 'approved' ? 'Joined' : c.my_status === 'pending' ? 'Pending' : 'Join'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <form onSubmit={handleCreate} className="w-full max-w-md rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-3 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-semibold">Create Programming Community</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Community name (e.g. Rust Systems Malawi)"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What is this community about?"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                {categories.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                <option value="public">Public</option>
                <option value="private">Private (Approval Required)</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={form.rules}
              onChange={(e) => setForm({ ...form, rules: e.target.value })}
              placeholder="Community rules (one per line)"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
            />
            <button type="submit" className="w-full rounded-lg bg-violet-600 py-2 text-sm font-semibold text-white">
              Create Community
            </button>
          </form>
        </div>
      )}
    </AppShell>
  );
}

function CommunityDetailView({ slug }: { slug: string }) {
  const { user, notifyToast } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'discussions' | 'announcements' | 'resources' | 'members'>('discussions');
  const [memberSearch, setMemberSearch] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postCode, setPostCode] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<any>(`/api/communities/${encodeURIComponent(slug)}`);
      setData(res);
    } catch {
      setData(null);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return (
      <AppShell title="Community">
        <div className="h-48 rounded-xl bg-white dark:bg-[#111520] animate-pulse" />
      </AppShell>
    );
  }

  const comm: CommunityItem = data.community;
  const isJoined = comm.my_status === 'approved';
  const isGroupAdmin = comm.my_role === 'admin' || comm.my_role === 'moderator' || user?.roles.includes('super_admin');

  const handleJoin = async () => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    await apiRequest(`/api/communities/${comm.id}/join`, { method: 'POST' });
    load();
  };

  const publishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/communities/${comm.id}/posts`, {
        method: 'POST',
        body: JSON.stringify({ content: postContent, code_snippet: postCode }),
      });
      setPostContent('');
      setPostCode('');
      load();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const publishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/communities/${comm.id}/announcements`, {
        method: 'POST',
        body: JSON.stringify({ title: annTitle, content: annBody }),
      });
      setAnnTitle('');
      setAnnBody('');
      load();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const addResource = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/communities/${comm.id}/resources`, {
        method: 'POST',
        body: JSON.stringify({ title: resTitle, url: resUrl }),
      });
      setResTitle('');
      setResUrl('');
      load();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const approveMember = async (userId: string) => {
    await apiRequest(`/api/communities/${comm.id}/members/${userId}/approve`, { method: 'POST' });
    load();
  };

  return (
    <AppShell title={comm.name}>
      <div className="max-w-5xl space-y-5">
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                {comm.category} · {comm.visibility} · {comm.members_count} members
              </p>
              <h2 className="mt-1 text-xl sm:text-2xl font-display font-bold">{comm.name}</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">{comm.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isJoined && comm.conversation_id && (
                <Link
                  to={`/messages?conversation=${comm.conversation_id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Community Chat</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleJoin}
                className={`rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  isJoined
                    ? 'border border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
                    : 'bg-violet-600 text-white hover:bg-violet-500'
                }`}
              >
                {isJoined ? 'Leave Community' : comm.my_status === 'pending' ? 'Request Pending' : 'Join Community'}
              </button>
            </div>
          </div>

          {comm.rules?.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06]">
              <p className="text-xs font-semibold text-slate-500 mb-1.5">Community Guidelines</p>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                {comm.rules.map((r, i) => (
                  <li key={i}>{i + 1}. {r}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {comm.locked ? (
          <EmptyState
            icon={Lock}
            title="Private Community"
            description="Request membership approval above to view discussions, resources, members, and group chat."
          />
        ) : (
          <>
            <div className="flex gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#111520] w-full sm:w-fit max-w-full overflow-x-auto">
              {(['discussions', 'announcements', 'resources', 'members'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium capitalize whitespace-nowrap shrink-0 ${
                    tab === t ? 'bg-white dark:bg-[#1B2234] text-slate-900 dark:text-white' : 'text-slate-500'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {tab === 'discussions' && (
              <div className="space-y-4">
                {isJoined && (
                  <form onSubmit={publishPost} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
                    <textarea
                      rows={3}
                      required
                      value={postContent}
                      onChange={(e) => setPostContent(e.target.value)}
                      placeholder={`Share an update or question with ${comm.name}...`}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
                    />
                    <textarea
                      rows={2}
                      value={postCode}
                      onChange={(e) => setPostCode(e.target.value)}
                      placeholder="Optional code snippet..."
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-950 text-slate-100 p-3 text-xs font-mono"
                    />
                    <div className="flex justify-end">
                      <button type="submit" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white">
                        Post to Community
                      </button>
                    </div>
                  </form>
                )}

                {data.posts.length === 0 ? (
                  <EmptyState icon={Users} title="No discussions yet" description="Join the community and start the first thread." />
                ) : (
                  data.posts.map((p: any) => (
                    <article key={p.id} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
                      <div className="flex items-center gap-2.5 text-xs">
                        <Avatar name={p.author_name} src={p.author_avatar} size="xs" />
                        <span className="font-semibold">{p.author_name}</span>
                        <span className="text-slate-500">@{p.author_username}</span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{p.content}</p>
                      {p.code_snippet && <CodeBlock code={p.code_snippet} />}
                    </article>
                  ))
                )}
              </div>
            )}

            {tab === 'announcements' && (
              <div className="space-y-4">
                {isGroupAdmin && (
                  <form onSubmit={publishAnnouncement} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
                    <input
                      type="text"
                      required
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="Announcement title"
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={2}
                      required
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      placeholder="Announcement message"
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
                    />
                    <button type="submit" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white">
                      Publish Announcement
                    </button>
                  </form>
                )}
                {data.announcements.map((a: any) => (
                  <div key={a.id} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5">
                    <h4 className="font-semibold">{a.title}</h4>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{a.content}</p>
                  </div>
                ))}
              </div>
            )}

            {tab === 'resources' && (
              <div className="space-y-4">
                {isJoined && (
                  <form onSubmit={addResource} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={resTitle}
                      onChange={(e) => setResTitle(e.target.value)}
                      placeholder="Resource title"
                      className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
                    />
                    <input
                      type="url"
                      required
                      value={resUrl}
                      onChange={(e) => setResUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
                    />
                    <button type="submit" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white">
                      Share
                    </button>
                  </form>
                )}
                {data.resources.map((r: any) => (
                  <a
                    key={r.id}
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 hover:border-violet-500/40"
                  >
                    <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">{r.title}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{r.url}</p>
                  </a>
                ))}
              </div>
            )}

            {tab === 'members' && (
              <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-4">
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members..."
                  className="w-full max-w-xs rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
                />
                <div className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                  {data.members
                    .filter((m: any) => `${m.full_name} ${m.username}`.toLowerCase().includes(memberSearch.toLowerCase()))
                    .map((m: any) => (
                      <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                        <Link to={`/profile/${m.username}`} className="flex items-center gap-3">
                          <Avatar name={m.full_name} src={m.avatar_url} size="sm" />
                          <div>
                            <p className="text-sm font-medium">{m.full_name}</p>
                            <p className="text-xs text-slate-500">
                              @{m.username} · {m.country} · {m.role}
                            </p>
                          </div>
                        </Link>
                        {m.status === 'pending' && isGroupAdmin && (
                          <button
                            type="button"
                            onClick={() => approveMember(m.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                          >
                            <Shield className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
