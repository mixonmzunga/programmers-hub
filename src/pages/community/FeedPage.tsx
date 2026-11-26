import React, { useCallback, useEffect, useState } from 'react';
import { Code, ImagePlus, Newspaper, Search, Send } from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { PostCard } from '../../components/cards/PostCard';
import { EmptyState } from '../../components/common/EmptyState';
import { ReportModal } from '../../components/common/ReportModal';
import { FEED_CATEGORIES, type PostItem } from '../../types';

export function FeedPage() {
  const { user, notifyToast, subscribeWs } = useAuth();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [category, setCategory] = useState<string>('All Posts');
  const [sort, setSort] = useState<'latest' | 'trending' | 'following' | 'bookmarked'>('latest');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ type: string; id: string; label?: string } | null>(null);

  // Composer state
  const [postType, setPostType] = useState('text');
  const [postCategory, setPostCategory] = useState('General Programming');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [codeLanguage, setCodeLanguage] = useState('typescript');
  const [externalUrl, setExternalUrl] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchPosts = useCallback(
    async (offset = 0, append = false) => {
      if (!append) setLoading(true);
      try {
        const params = new URLSearchParams({
          category,
          sort: sort === 'bookmarked' ? 'latest' : sort,
          q: search,
          limit: '15',
          offset: String(offset),
        });
        if (sort === 'bookmarked') params.set('bookmarked', '1');
        const res = await apiRequest<{ posts: PostItem[] }>(`/api/posts?${params.toString()}`);
        setHasMore(res.posts.length === 15);
        setPosts((prev) => (append ? [...prev, ...res.posts] : res.posts));
      } catch {}
      setLoading(false);
    },
    [category, sort, search]
  );

  useEffect(() => {
    fetchPosts(0, false);
  }, [fetchPosts]);

  useEffect(() => {
    return subscribeWs((event, payload) => {
      if (event === 'post:new' && sort === 'latest' && (category === 'All Posts' || payload.category === category)) {
        setPosts((prev) => (prev.some((p) => p.id === payload.id) ? prev : [payload, ...prev]));
      }
    });
  }, [subscribeWs, sort, category]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFile(file);
      setMediaUrl(res.url);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);
      const res = await apiRequest<{ post: PostItem }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          post_type: postType,
          category: postCategory,
          title,
          content,
          code_snippet: codeSnippet,
          code_language: codeLanguage,
          external_url: externalUrl,
          tags,
          media_urls: mediaUrl ? [mediaUrl] : [],
        }),
      });
      setPosts((prev) => (prev.some((p) => p.id === res.post.id) ? prev : [res.post, ...prev]));
      setTitle('');
      setContent('');
      setCodeSnippet('');
      setExternalUrl('');
      setTagsInput('');
      setMediaUrl('');
      notifyToast('success', 'Published to Community Feed.');
    } catch (err: any) {
      notifyToast('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Community Feed">
      <div className="max-w-4xl space-y-5">
        {/* Full Composer */}
        {user && (
          <form
            onSubmit={handleCreatePost}
            className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs font-medium"
              >
                <option value="text">Text Post</option>
                <option value="code">Code Snippet</option>
                <option value="tutorial">Programming Tutorial</option>
                <option value="question">Technical Question</option>
                <option value="project_announcement">Project Announcement</option>
                <option value="link">Link Share</option>
                <option value="educational">Educational Content</option>
              </select>

              <select
                value={postCategory}
                onChange={(e) => setPostCategory(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs font-medium"
              >
                {FEED_CATEGORIES.filter((c) => c !== 'All Posts').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Tags: react, sql, malawi"
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              />
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Optional headline or tutorial title"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />

            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your post, tutorial notes, or engineering question..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
            />

            {(postType === 'code' || postType === 'tutorial' || codeSnippet) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Code className="h-3.5 w-3.5" /> Code Snippet
                  </span>
                  <select
                    value={codeLanguage}
                    onChange={(e) => setCodeLanguage(e.target.value)}
                    className="rounded border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-2 py-1 text-xs font-mono"
                  >
                    <option value="typescript">typescript</option>
                    <option value="javascript">javascript</option>
                    <option value="python">python</option>
                    <option value="php">php</option>
                    <option value="sql">sql</option>
                    <option value="dart">dart</option>
                    <option value="bash">bash</option>
                  </select>
                </div>
                <textarea
                  rows={4}
                  value={codeSnippet}
                  onChange={(e) => setCodeSnippet(e.target.value)}
                  placeholder="// Paste code snippet..."
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-950 p-3 text-xs font-mono text-slate-100"
                />
              </div>
            )}

            {postType === 'link' && (
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
              />
            )}

            {mediaUrl && (
              <img src={mediaUrl} alt="Preview" className="max-h-52 rounded-lg border border-slate-200 dark:border-white/10 object-cover" />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Attach Image</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
                {postType !== 'code' && !codeSnippet && (
                  <button
                    type="button"
                    onClick={() => setPostType('code')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    <Code className="h-3.5 w-3.5" />
                    <span>Add Code</span>
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? 'Publishing...' : 'Publish'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Filter & Sort Controls */}
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D12] w-full sm:w-auto max-w-full overflow-x-auto">
              {[
                { id: 'latest', label: 'Latest' },
                { id: 'trending', label: 'Trending' },
                ...(user
                  ? [
                      { id: 'following', label: 'Following' },
                      { id: 'bookmarked', label: 'Saved' },
                    ]
                  : []),
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSort(tab.id as any)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    sort === tab.id
                      ? 'bg-white dark:bg-[#1B2234] text-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 w-full sm:max-w-xs">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter feed..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {FEED_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  category === cat
                    ? 'border-violet-500 bg-violet-600/15 text-violet-600 dark:text-violet-300'
                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Feed Posts */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-xl bg-white dark:bg-[#111520] border border-slate-200 dark:border-white/[0.06] animate-pulse" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <EmptyState
            icon={Newspaper}
            title="No posts match this filter"
            description="Try switching categories or share a new post with the community."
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
            {hasMore && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => fetchPosts(posts.length, true)}
                  className="rounded-lg border border-slate-200 dark:border-white/10 px-5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Load More Posts
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </AppShell>
  );
}
