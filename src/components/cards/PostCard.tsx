import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  ExternalLink,
  Flag,
  Heart,
  MessageCircle,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import type { CommentItem, PostItem } from '../../types';
import { Avatar } from '../common/Avatar';
import { CodeBlock } from '../common/CodeBlock';

export function PostCard({
  post,
  onUpdated,
  onDeleted,
  onReport,
}: {
  post: PostItem;
  onUpdated: (updated: PostItem) => void;
  onDeleted: (postId: string) => void;
  onReport: (target: { type: string; id: string; label?: string }) => void;
}) {
  const { user, notifyToast } = useAuth();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);

  const isOwner = user?.id === post.author_id;
  const isStaff = user?.roles.includes('super_admin') || user?.roles.includes('moderator');

  const toggleLike = async () => {
    if (!user) {
      notifyToast('info', 'Sign in to like posts.');
      return;
    }
    try {
      const res = await apiRequest<{ liked: boolean; likes_count: number }>(`/api/posts/${post.id}/like`, {
        method: 'POST',
      });
      onUpdated({ ...post, liked_by_me: res.liked, likes_count: res.likes_count });
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const toggleBookmark = async () => {
    if (!user) {
      notifyToast('info', 'Sign in to bookmark posts.');
      return;
    }
    try {
      const res = await apiRequest<{ bookmarked: boolean }>('/api/bookmarks', {
        method: 'POST',
        body: JSON.stringify({ target_type: 'post', target_id: post.id }),
      });
      onUpdated({ ...post, bookmarked_by_me: res.bookmarked });
      notifyToast('success', res.bookmarked ? 'Saved to bookmarks.' : 'Removed from bookmarks.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const loadComments = async () => {
    const nextState = !commentsOpen;
    setCommentsOpen(nextState);
    if (nextState) {
      setLoadingComments(true);
      try {
        const res = await apiRequest<{ comments: CommentItem[] }>(`/api/posts/${post.id}/comments`);
        setComments(res.comments);
      } catch {}
      setLoadingComments(false);
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !commentText.trim()) return;
    try {
      const res = await apiRequest<{ comment: CommentItem }>(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: commentText.trim(), parent_id: replyTo?.id || null }),
      });
      setComments((prev) => [...prev, res.comment]);
      setCommentText('');
      setReplyTo(null);
      onUpdated({ ...post, comments_count: post.comments_count + 1 });
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const saveEdit = async () => {
    try {
      await apiRequest(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: editContent }),
      });
      onUpdated({ ...post, content: editContent });
      setEditing(false);
      notifyToast('success', 'Post updated.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleDelete = async () => {
    try {
      await apiRequest(`/api/posts/${post.id}`, { method: 'DELETE' });
      onDeleted(post.id);
      notifyToast('success', 'Post removed.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(`${window.location.origin}/feed?post=${post.id}`);
    notifyToast('success', 'Post link copied to clipboard.');
  };

  const topComments = comments.filter((c) => !c.parent_id);
  const repliesByParent = comments.reduce<Record<string, CommentItem[]>>((acc, c) => {
    if (c.parent_id) {
      acc[c.parent_id] = acc[c.parent_id] || [];
      acc[c.parent_id].push(c);
    }
    return acc;
  }, {});

  return (
    <article className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-5 space-y-3.5 sm:space-y-4 min-w-0">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to={`/profile/${post.author_username}`}>
            <Avatar name={post.author_name} src={post.author_avatar} size="md" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                to={`/profile/${post.author_username}`}
                className="text-sm font-semibold text-slate-900 dark:text-white hover:text-violet-400 truncate"
              >
                {post.author_name}
              </Link>
              <span className="text-xs text-slate-500 dark:text-slate-400">@{post.author_username}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
              <span>{post.category}</span>
              <span aria-hidden="true">·</span>
              <span>{post.post_type.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <time className="tabular-nums">{new Date(post.created_at + 'Z').toLocaleDateString()}</time>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(isOwner || isStaff) && (
            <>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  title="Edit post"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleDelete}
                title="Delete post"
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {user && !isOwner && (
            <button
              type="button"
              onClick={() => onReport({ type: 'post', id: post.id, label: post.title || post.content.slice(0, 60) })}
              title="Report post"
              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-500/10"
            >
              <Flag className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="space-y-3 min-w-0">
        {post.title && (
          <h3 className="text-base sm:text-lg font-display font-semibold text-slate-900 dark:text-white break-words">
            {post.title}
          </h3>
        )}

        {editing ? (
          <div className="space-y-2">
            <textarea
              rows={4}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white"
              >
                Save Changes
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
            {post.content}
          </p>
        )}

        {post.code_snippet && <CodeBlock code={post.code_snippet} language={post.code_language} />}

        {post.external_url && (
          <a
            href={post.external_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline max-w-full"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate max-w-full sm:max-w-md">{post.external_url}</span>
          </a>
        )}

        {post.media?.length > 0 && (
          <div className={`grid gap-2 ${post.media.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            {post.media.map((m) => (
              <img
                key={m.id}
                src={m.media_url}
                alt={post.title || 'Post attachment'}
                referrerPolicy="no-referrer"
                className="w-full max-h-80 sm:max-h-96 object-cover rounded-lg border border-slate-200 dark:border-white/10"
              />
            ))}
          </div>
        )}

        {post.tags?.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
            {post.tags.map((tag, idx) => (
              <React.Fragment key={tag}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>#{tag}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={toggleLike}
            className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
              post.liked_by_me ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400 hover:text-rose-500'
            }`}
          >
            <Heart className={`h-4 w-4 ${post.liked_by_me ? 'fill-current' : ''}`} />
            <span className="tabular-nums">{post.likes_count}</span>
          </button>

          <button
            type="button"
            onClick={loadComments}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-400 transition-colors"
          >
            <MessageCircle className="h-4 w-4" />
            <span className="tabular-nums">{post.comments_count}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Share2 className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>

        <button
          type="button"
          onClick={toggleBookmark}
          aria-label="Bookmark post"
          className={`p-1.5 rounded-lg transition-colors ${
            post.bookmarked_by_me
              ? 'text-violet-500'
              : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${post.bookmarked_by_me ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Comments Drawer */}
      {commentsOpen && (
        <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] space-y-3">
          {user && (
            <form onSubmit={submitComment} className="space-y-2">
              {replyTo && (
                <div className="flex items-center justify-between text-xs text-violet-400">
                  <span>Replying to @{replyTo.author_username}</span>
                  <button type="button" onClick={() => setReplyTo(null)} className="hover:underline">
                    Clear
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 shrink-0"
                >
                  Reply
                </button>
              </div>
            </form>
          )}

          {loadingComments ? (
            <p className="text-xs text-slate-500">Loading comments...</p>
          ) : topComments.length === 0 ? (
            <p className="text-xs text-slate-500">No comments yet. Start the discussion.</p>
          ) : (
            <div className="space-y-3">
              {topComments.map((c) => (
                <div key={c.id} className="space-y-2">
                  <div className="flex items-start gap-2.5">
                    <Avatar name={c.author_name} src={c.author_avatar} size="xs" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <Link to={`/profile/${c.author_username}`} className="font-semibold text-slate-900 dark:text-white">
                          {c.author_name}
                        </Link>
                        <span className="text-slate-500">@{c.author_username}</span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">{c.content}</p>
                      {user && (
                        <button
                          type="button"
                          onClick={() => setReplyTo(c)}
                          className="mt-1 text-[11px] font-medium text-slate-500 hover:text-violet-400"
                        >
                          Reply
                        </button>
                      )}
                    </div>
                  </div>

                  {repliesByParent[c.id]?.map((r) => (
                    <div key={r.id} className="ml-4 sm:ml-8 flex items-start gap-2.5 pl-3 border-l border-slate-200 dark:border-white/10">
                      <Avatar name={r.author_name} src={r.author_avatar} size="xs" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs flex-wrap">
                          <span className="font-semibold text-slate-900 dark:text-white">{r.author_name}</span>
                          <span className="text-slate-500">@{r.author_username}</span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5 break-words">{r.content}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
