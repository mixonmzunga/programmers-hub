import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  ExternalLink,
  Flag,
  FolderGit2,
  Github,
  Heart,
  MessageCircle,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { Avatar } from '../../components/common/Avatar';
import { EmptyState } from '../../components/common/EmptyState';
import { ReportModal } from '../../components/common/ReportModal';
import type { ProjectItem } from '../../types';

const PROJECT_CATEGORIES = ['All', 'Web Application', 'Mobile App', 'API / Backend', 'AI / ML', 'Developer Tool', 'Cybersecurity', 'Open Source'];

export function ProjectsPage() {
  const { user, notifyToast } = useAuth();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [sort, setSort] = useState<'latest' | 'trending' | 'featured' | 'popular'>('latest');
  const [category, setCategory] = useState('All');
  const [techFilter, setTechFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [detailProject, setDetailProject] = useState<ProjectItem | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState('');
  const [reportTarget, setReportTarget] = useState<{ type: string; id: string; label?: string } | null>(null);

  // Submission form
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Web Application',
    technologies: '',
    github_url: '',
    live_demo_url: '',
    status: 'In Development',
    thumbnail_url: '',
    screenshots: [] as string[],
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ sort, category, tech: techFilter, q: search });
      const res = await apiRequest<{ projects: ProjectItem[] }>(`/api/projects?${p.toString()}`);
      setProjects(res.projects);
    } catch {}
    setLoading(false);
  }, [sort, category, techFilter, search]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleUploadThumb = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFile(file);
      setForm((f) => ({ ...f, thumbnail_url: res.url }));
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleUploadScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFile(file);
      setForm((f) => ({ ...f, screenshots: [...f.screenshots, res.url] }));
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          technologies: form.technologies.split(',').map((t) => t.trim()).filter(Boolean),
        }),
      });
      setCreateOpen(false);
      setForm({
        title: '',
        description: '',
        category: 'Web Application',
        technologies: '',
        github_url: '',
        live_demo_url: '',
        status: 'In Development',
        thumbnail_url: '',
        screenshots: [],
      });
      notifyToast('success', 'Project published to the showcase.');
      loadProjects();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const toggleLike = async (proj: ProjectItem) => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    try {
      const res = await apiRequest<{ liked: boolean; likes_count: number }>(`/api/projects/${proj.id}/like`, {
        method: 'POST',
      });
      setProjects((prev) =>
        prev.map((p) => (p.id === proj.id ? { ...p, liked_by_me: res.liked, likes_count: res.likes_count } : p))
      );
      if (detailProject?.id === proj.id) {
        setDetailProject({ ...detailProject, liked_by_me: res.liked, likes_count: res.likes_count });
      }
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const toggleBookmark = async (proj: ProjectItem) => {
    if (!user) return;
    try {
      const res = await apiRequest<{ bookmarked: boolean }>('/api/bookmarks', {
        method: 'POST',
        body: JSON.stringify({ target_type: 'project', target_id: proj.id }),
      });
      setProjects((prev) => prev.map((p) => (p.id === proj.id ? { ...p, bookmarked_by_me: res.bookmarked } : p)));
    } catch {}
  };

  const openDetail = async (proj: ProjectItem) => {
    setDetailProject(proj);
    try {
      const res = await apiRequest<{ comments: any[] }>(`/api/projects/${proj.id}/comments`);
      setComments(res.comments);
    } catch {}
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject || !commentText.trim()) return;
    try {
      const res = await apiRequest<{ comment: any }>(`/api/projects/${detailProject.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: commentText.trim() }),
      });
      setComments((prev) => [...prev, res.comment]);
      setCommentText('');
      setProjects((prev) =>
        prev.map((p) => (p.id === detailProject.id ? { ...p, comments_count: p.comments_count + 1 } : p))
      );
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const deleteProject = async (id: string) => {
    try {
      await apiRequest(`/api/projects/${id}`, { method: 'DELETE' });
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setDetailProject(null);
      notifyToast('success', 'Project removed.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const contactOwner = async (ownerId: string) => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    const res = await apiRequest<{ conversationId: string }>('/api/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId: ownerId }),
    });
    navigate(`/messages?conversation=${res.conversationId}`);
  };

  return (
    <AppShell title="Developer Project Showcase">
      <div className="space-y-5">
        {/* Controls Bar */}
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D12] w-full sm:w-auto max-w-full overflow-x-auto">
              {(['latest', 'trending', 'featured', 'popular'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSort(s)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap shrink-0 ${
                    sort === s ? 'bg-white dark:bg-[#1B2234] text-slate-900 dark:text-white' : 'text-slate-500'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            {user && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0 w-full sm:w-auto"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Submit Project</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
            >
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              value={techFilter}
              onChange={(e) => setTechFilter(e.target.value)}
              placeholder="Filter by technology (e.g. React, Python)"
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Gallery */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 rounded-xl bg-white dark:bg-[#111520] animate-pulse" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <EmptyState
            icon={FolderGit2}
            title="No projects published yet"
            description="Showcase your software project with screenshots, stack tags, and repository links."
            actionLabel={user ? 'Submit First Project' : undefined}
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((proj) => (
              <article
                key={proj.id}
                className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {proj.thumbnail_url ? (
                    <img
                      src={proj.thumbnail_url}
                      alt={proj.title}
                      referrerPolicy="no-referrer"
                      className="h-44 w-full object-cover border-b border-slate-200 dark:border-white/[0.06]"
                    />
                  ) : (
                    <div className="h-36 bg-gradient-to-br from-slate-100 to-violet-100 dark:from-slate-900 dark:to-[#1A1F35] flex items-center justify-center border-b border-slate-200 dark:border-white/[0.06]">
                      <FolderGit2 className="h-8 w-8 text-violet-600/70 dark:text-violet-400/70" />
                    </div>
                  )}
                  <div className="p-5 space-y-2.5">
                    <p className="text-xs text-slate-500">
                      {proj.category} · {proj.status} {proj.is_featured ? '· Featured' : ''}
                    </p>
                    <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                      {proj.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                      {proj.description}
                    </p>
                    {proj.technologies.length > 0 && (
                      <p className="text-xs font-mono text-slate-500 truncate">
                        {proj.technologies.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-4 pt-3 border-t border-slate-200 dark:border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <Link to={`/profile/${proj.owner_username}`} className="flex items-center gap-2 min-w-0">
                      <Avatar name={proj.owner_name} src={proj.owner_avatar} size="xs" />
                      <span className="truncate font-medium">@{proj.owner_username}</span>
                    </Link>
                    <div className="flex items-center gap-3 text-slate-500">
                      <button
                        type="button"
                        onClick={() => toggleLike(proj)}
                        className={`inline-flex items-center gap-1 ${proj.liked_by_me ? 'text-rose-500' : ''}`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${proj.liked_by_me ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{proj.likes_count}</span>
                      </button>
                      <button type="button" onClick={() => openDetail(proj)} className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span className="tabular-nums">{proj.comments_count}</span>
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDetail(proj)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    View Project
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Create Project Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-semibold">Publish Software Project</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Project title"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <textarea
              rows={4}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the problem solved, architecture, and features..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
              >
                {PROJECT_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
              >
                <option value="Planning">Planning</option>
                <option value="In Development">In Development</option>
                <option value="Completed">Completed</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <input
              type="text"
              value={form.technologies}
              onChange={(e) => setForm({ ...form, technologies: e.target.value })}
              placeholder="Technologies used (e.g. TypeScript, React, PostgreSQL)"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="url"
                value={form.github_url}
                onChange={(e) => setForm({ ...form, github_url: e.target.value })}
                placeholder="GitHub repository URL"
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
              />
              <input
                type="url"
                value={form.live_demo_url}
                onChange={(e) => setForm({ ...form, live_demo_url: e.target.value })}
                placeholder="Live demo URL"
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/5">
                <Upload className="h-3.5 w-3.5" />
                <span>{form.thumbnail_url ? 'Thumbnail Ready' : 'Upload Thumbnail'}</span>
                <input type="file" accept="image/*" onChange={handleUploadThumb} className="hidden" />
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/5">
                <Upload className="h-3.5 w-3.5" />
                <span>Add Screenshot ({form.screenshots.length})</span>
                <input type="file" accept="image/*" onChange={handleUploadScreenshot} className="hidden" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white">
                Publish Project
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Project Detail Modal */}
      {detailProject && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-5 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  {detailProject.category} · {detailProject.status}
                </p>
                <h2 className="text-lg sm:text-xl font-display font-bold mt-1">{detailProject.title}</h2>
              </div>
              <button type="button" onClick={() => setDetailProject(null)} className="p-1 shrink-0">
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailProject.thumbnail_url && (
              <img
                src={detailProject.thumbnail_url}
                alt={detailProject.title}
                className="w-full max-h-72 object-cover rounded-lg border border-slate-200 dark:border-white/10"
              />
            )}

            <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
              {detailProject.description}
            </p>

            {detailProject.screenshots?.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detailProject.screenshots.map((s) => (
                  <img key={s.id} src={s.image_url} alt="Screenshot" className="rounded-lg border border-slate-200 dark:border-white/10 object-cover h-36 w-full" />
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {detailProject.github_url && (
                <a
                  href={detailProject.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Github className="h-3.5 w-3.5" /> GitHub Repo
                </a>
              )}
              {detailProject.live_demo_url && (
                <a
                  href={detailProject.live_demo_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Live Demo
                </a>
              )}
              {user && user.id !== detailProject.owner_id && (
                <button
                  type="button"
                  onClick={() => contactOwner(detailProject.owner_id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Contact Owner
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleBookmark(detailProject)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <Bookmark className="h-3.5 w-3.5" /> Save
              </button>
              {user && user.id === detailProject.owner_id && (
                <button
                  type="button"
                  onClick={() => deleteProject(detailProject.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 px-3 py-1.5 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
              {user && user.id !== detailProject.owner_id && (
                <button
                  type="button"
                  onClick={() => setReportTarget({ type: 'project', id: detailProject.id, label: detailProject.title })}
                  className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 ml-auto"
                >
                  <Flag className="h-3.5 w-3.5" /> Report
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-3">
              <h4 className="text-sm font-semibold">Discussion ({comments.length})</h4>
              {user && (
                <form onSubmit={submitComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Share technical feedback on this project..."
                    className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
                  />
                  <button type="submit" className="rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white">
                    Post
                  </button>
                </form>
              )}
              <div className="space-y-2.5 max-h-48 overflow-y-auto">
                {comments.map((c) => (
                  <div key={c.id} className="text-xs space-y-0.5">
                    <span className="font-semibold">{c.author_name}</span>{' '}
                    <span className="text-slate-500">@{c.author_username}</span>
                    <p className="text-slate-700 dark:text-slate-300">{c.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </AppShell>
  );
}
