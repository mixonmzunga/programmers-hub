import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Code, ImagePlus, Megaphone, Newspaper, Send, UserPlus } from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { PostCard } from '../../components/cards/PostCard';
import { Avatar } from '../../components/common/Avatar';
import { EmptyState } from '../../components/common/EmptyState';
import { ReportModal } from '../../components/common/ReportModal';
import { FEED_CATEGORIES, type PostItem, type ProjectItem } from '../../types';

export function DashboardPage() {
  const { user, onlineUserIds, notifyToast, subscribeWs } = useAuth();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [featuredProjects, setFeaturedProjects] = useState<ProjectItem[]>([]);
  const [sidebar, setSidebar] = useState<{
    onlineMembers: any[];
    popularCommunities: any[];
    suggestedDevelopers: any[];
    trendingTopics: { tag: string; count: number }[];
    announcements: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [reportTarget, setReportTarget] = useState<{ type: string; id: string; label?: string } | null>(null);

  // Quick Post Composer state
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<string>('General Programming');
  const [showCode, setShowCode] = useState(false);
  const [codeSnippet, setCodeSnippet] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [posting, setPosting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [feedRes, sideRes, projRes] = await Promise.all([
        apiRequest<{ posts: PostItem[] }>('/api/posts?limit=15'),
        apiRequest<any>('/api/dashboard/sidebar'),
        apiRequest<{ projects: ProjectItem[] }>('/api/projects?sort=featured'),
      ]);
      setPosts(feedRes.posts);
      setSidebar(sideRes);
      setFeaturedProjects(projRes.projects.slice(0, 2));
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
    return subscribeWs((event, payload) => {
      if (event === 'post:new') {
        setPosts((prev) => (prev.some((p) => p.id === payload.id) ? prev : [payload, ...prev]));
      }
    });
  }, [loadData, subscribeWs]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFile(file);
      setMediaUrl(res.url);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setPosting(true);
    try {
      const res = await apiRequest<{ post: PostItem }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          post_type: codeSnippet.trim() ? 'code' : mediaUrl ? 'image' : 'text',
          category,
          content: content.trim(),
          code_snippet: codeSnippet,
          media_urls: mediaUrl ? [mediaUrl] : [],
        }),
      });
      setPosts((prev) => (prev.some((p) => p.id === res.post.id) ? prev : [res.post, ...prev]));
      setContent('');
      setCodeSnippet('');
      setMediaUrl('');
      setShowCode(false);
      notifyToast('success', 'Post published to the community feed.');
    } catch (err: any) {
      notifyToast('error', err.message);
    } finally {
      setPosting(false);
    }
  };

  const toggleFollow = async (devId: string) => {
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/follows/${devId}`, { method: 'POST' });
      setSidebar((prev) =>
        prev
          ? {
              ...prev,
              suggestedDevelopers: prev.suggestedDevelopers.map((d) =>
                d.id === devId ? { ...d, is_following: res.following } : d
              ),
            }
          : prev
      );
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const rightRail = (
    <>
      {sidebar && sidebar.announcements.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400">
            <Megaphone className="h-3.5 w-3.5" />
            <span>Community Announcements</span>
          </div>
          {sidebar.announcements.map((a) => (
            <div key={a.id} className="text-sm border-t border-slate-200 dark:border-white/[0.06] pt-2.5 first:border-0 first:pt-0">
              <p className="font-semibold text-slate-900 dark:text-white">{a.title}</p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{a.body}</p>
            </div>
          ))}
        </section>
      )}

      {/* Online Members */}
      <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">Online Members</h2>
          <span className="text-xs font-mono tabular-nums text-emerald-500">{onlineUserIds.size} online</span>
        </div>
        {sidebar?.onlineMembers && sidebar.onlineMembers.length > 0 ? (
          <div className="space-y-2.5">
            {sidebar.onlineMembers.map((m) => (
              <Link
                key={m.id}
                to={`/profile/${m.username}`}
                className="flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.03] rounded-lg p-1 -mx-1"
              >
                <Avatar name={m.full_name} src={m.avatar_url} size="xs" isOnline />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{m.full_name}</p>
                  <p className="text-[11px] text-slate-500 truncate">@{m.username}</p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Live connected members appear here.</p>
        )}
      </section>

      {/* Popular Communities */}
      <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">Popular Communities</h2>
          <Link to="/communities" className="text-xs text-violet-500 hover:underline">
            View all
          </Link>
        </div>
        <div className="space-y-2.5">
          {(sidebar?.popularCommunities || []).map((c) => (
            <Link
              key={c.id}
              to={`/communities/${c.slug}`}
              className="block rounded-lg p-2 -mx-2 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{c.name}</p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {c.category} · {c.members_count} members
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Suggested Developers */}
      <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
        <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">Suggested Developers</h2>
        {sidebar?.suggestedDevelopers && sidebar.suggestedDevelopers.length > 0 ? (
          <div className="space-y-3">
            {sidebar.suggestedDevelopers.map((dev) => (
              <div key={dev.id} className="flex items-center justify-between gap-2">
                <Link to={`/profile/${dev.username}`} className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={dev.full_name} src={dev.avatar_url} size="xs" isOnline={onlineUserIds.has(dev.id)} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{dev.full_name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{dev.country}</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => toggleFollow(dev.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium shrink-0 ${
                    dev.is_following
                      ? 'border border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                      : 'bg-violet-600 text-white hover:bg-violet-500'
                  }`}
                >
                  {dev.is_following ? 'Following' : 'Follow'}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Invite developers to grow your network.</p>
        )}
      </section>

      {/* Trending Topics */}
      {sidebar?.trendingTopics && sidebar.trendingTopics.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-2.5">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">Trending Topics</h2>
          <div className="space-y-1.5">
            {sidebar.trendingTopics.map((t) => (
              <Link
                key={t.tag}
                to={`/explore?q=${encodeURIComponent(t.tag)}`}
                className="flex items-center justify-between text-xs py-1 text-slate-600 dark:text-slate-300 hover:text-violet-400"
              >
                <span>#{t.tag}</span>
                <span className="font-mono tabular-nums text-slate-500">{t.count} posts</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );

  return (
    <AppShell title="Dashboard" rightSidebar={rightRail}>
      <div className="space-y-6">
        {/* Welcome Banner */}
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white break-words">
              Welcome back, {user?.full_name}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {user?.country} · {user?.experience_level} · {user?.interests?.slice(0, 3).join(', ')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!user?.profile_completed && (
              <Link
                to="/auth/profile-setup"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Complete Profile</span>
              </Link>
            )}
            <Link
              to="/projects"
              className="rounded-lg border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              Showcase Project
            </Link>
          </div>
        </section>

        {/* Quick Post Composer */}
        <form
          onSubmit={handlePublish}
          className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <div className="hidden sm:block shrink-0">
              <Avatar name={user?.full_name || 'Dev'} src={user?.avatar_url} size="md" />
            </div>
            <div className="flex-1 min-w-0 space-y-3">
              <textarea
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Share a programming insight, tutorial, snippet, or project update..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm focus:outline-none focus:border-violet-500"
              />
              {showCode && (
                <textarea
                  rows={4}
                  value={codeSnippet}
                  onChange={(e) => setCodeSnippet(e.target.value)}
                  placeholder="Paste code snippet..."
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-950 p-3 text-xs font-mono text-slate-100"
                />
              )}
              {mediaUrl && (
                <img src={mediaUrl} alt="Attachment preview" className="max-h-56 rounded-lg border border-slate-200 dark:border-white/10 object-cover" />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="max-w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-2.5 py-1.5 text-xs"
              >
                {FEED_CATEGORIES.filter((c) => c !== 'All Posts').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border whitespace-nowrap shrink-0 ${
                  showCode
                    ? 'border-violet-500 text-violet-600 dark:text-violet-400 bg-violet-500/10'
                    : 'border-slate-200 dark:border-white/10 text-slate-500'
                }`}
              >
                <Code className="h-3.5 w-3.5" />
                <span>Code</span>
              </button>
              <label className="inline-flex items-center gap-1 cursor-pointer rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Image</span>
                <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
              </label>
            </div>
            <button
              type="submit"
              disabled={posting || !content.trim()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{posting ? 'Publishing...' : 'Publish Post'}</span>
            </button>
          </div>
        </form>

        {/* Featured Projects Strip */}
        {featuredProjects.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">Featured Projects</h2>
              <Link to="/projects" className="text-xs text-violet-500 hover:underline">
                Explore showcase
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {featuredProjects.map((proj) => (
                <Link
                  key={proj.id}
                  to="/projects"
                  className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 hover:border-violet-500/40 transition-colors"
                >
                  <p className="text-xs text-slate-500">
                    {proj.category} · {proj.status}
                  </p>
                  <h3 className="mt-1 text-sm font-display font-semibold text-slate-900 dark:text-white">{proj.title}</h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{proj.description}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Recent Community Feed */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">Community Activity</h2>
            <Link to="/feed" className="text-xs text-violet-500 hover:underline">
              Full feed
            </Link>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-40 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#111520] animate-pulse" />
              ))}
            </div>
          ) : posts.length === 0 ? (
            <EmptyState
              icon={Newspaper}
              title="The feed is ready for your first post"
              description="Share a code snippet, technical tutorial, or project announcement using the composer above."
            />
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onUpdated={(u) => setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)))}
                  onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                  onReport={setReportTarget}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </AppShell>
  );
}
