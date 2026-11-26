import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ExternalLink,
  Flag,
  Globe,
  MapPin,
  MessageSquare,
  Pencil,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { Avatar } from '../../components/common/Avatar';
import { PostCard } from '../../components/cards/PostCard';
import { ReportModal } from '../../components/common/ReportModal';
import { COUNTRIES, EXPERIENCE_LEVELS, type PostItem, type ProjectItem } from '../../types';

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user, onlineUserIds, notifyToast, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'projects' | 'posts' | 'skills' | 'activity'>('overview');
  const [loading, setLoading] = useState(true);
  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null);
  const [editingOpen, setEditingOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ type: string; id: string; label?: string } | null>(null);

  // Edit form
  const [editForm, setEditForm] = useState({
    full_name: '',
    bio: '',
    country: 'Malawi',
    city: '',
    experience_level: 'Intermediate',
    skills: '',
    github_url: '',
    linkedin_url: '',
    portfolio_url: '',
    website_url: '',
  });

  const loadProfile = useCallback(async () => {
    if (!username) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ profile: any }>(`/api/profiles/${encodeURIComponent(username)}`);
      setProfile(res.profile);
      setEditForm({
        full_name: res.profile.full_name || '',
        bio: res.profile.bio || '',
        country: res.profile.country || 'Malawi',
        city: res.profile.city || '',
        experience_level: res.profile.experience_level || 'Intermediate',
        skills: (res.profile.skills || []).join(', '),
        github_url: res.profile.github_url || '',
        linkedin_url: res.profile.linkedin_url || '',
        portfolio_url: res.profile.portfolio_url || '',
        website_url: res.profile.website_url || '',
      });
      const [postRes, projRes] = await Promise.all([
        apiRequest<{ posts: PostItem[] }>(`/api/posts?authorId=${res.profile.id}`),
        apiRequest<{ projects: ProjectItem[] }>(`/api/projects?ownerId=${res.profile.id}`),
      ]);
      setPosts(postRes.posts);
      setProjects(projRes.projects);
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const isMe = user?.id === profile?.id;

  const handleFollow = async () => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/follows/${profile.id}`, { method: 'POST' });
      setProfile((prev: any) => ({
        ...prev,
        is_following: res.following,
        stats: {
          ...prev.stats,
          followers: prev.stats.followers + (res.following ? 1 : -1),
        },
      }));
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleMessage = async () => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    try {
      const res = await apiRequest<{ conversationId: string }>('/api/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: profile.id }),
      });
      navigate(`/messages?conversation=${res.conversationId}`);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleUploadImage = async (field: 'avatar_url' | 'cover_url', file: File) => {
    try {
      const uploaded = await uploadFile(file);
      await apiRequest('/api/profiles/me', {
        method: 'PATCH',
        body: JSON.stringify({ [field]: uploaded.url }),
      });
      await loadProfile();
      await refreshUser();
      notifyToast('success', 'Profile image updated.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/profiles/me', {
        method: 'PATCH',
        body: JSON.stringify({
          ...editForm,
          skills: editForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setEditingOpen(false);
      await loadProfile();
      await refreshUser();
      notifyToast('success', 'Profile updated.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  if (loading) {
    return (
      <AppShell title="Developer Profile">
        <div className="h-64 rounded-xl bg-white dark:bg-[#111520] animate-pulse" />
      </AppShell>
    );
  }

  if (!profile) {
    return (
      <AppShell title="Developer Not Found">
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-8 text-center">
          <p className="text-sm text-slate-500">No developer profile matched @{username}.</p>
          <Link to="/explore" className="mt-4 inline-block text-sm text-violet-500 hover:underline">
            Explore Developers
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={profile.full_name}>
      <div className="max-w-5xl space-y-6">
        {/* Profile Header Card */}
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] overflow-hidden">
          <div className="h-36 sm:h-48 bg-gradient-to-r from-slate-900 via-[#191E36] to-violet-950 relative">
            {profile.cover_url && (
              <img src={profile.cover_url} alt="Profile cover" className="h-full w-full object-cover" />
            )}
            {isMe && (
              <label className="absolute top-3 right-3 inline-flex items-center gap-1.5 cursor-pointer rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white hover:bg-black/80">
                <Upload className="h-3.5 w-3.5" />
                <span>Cover</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleUploadImage('cover_url', e.target.files[0])}
                />
              </label>
            )}
          </div>

          <div className="px-4 sm:px-6 pb-5 sm:pb-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-10 relative">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4 min-w-0">
                <div className="relative w-fit shrink-0">
                  <Avatar
                    name={profile.full_name}
                    src={profile.avatar_url}
                    size="xl"
                    isOnline={onlineUserIds.has(profile.id)}
                  />
                  {isMe && (
                    <label
                      title="Update avatar"
                      className="absolute bottom-0 right-0 h-7 w-7 rounded-full bg-violet-600 text-white flex items-center justify-center cursor-pointer border-2 border-white dark:border-[#111520]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => e.target.files?.[0] && handleUploadImage('avatar_url', e.target.files[0])}
                      />
                    </label>
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white truncate">
                    {profile.full_name}
                  </h2>
                  <p className="text-sm text-slate-500 truncate">
                    @{profile.username} · {profile.experience_level}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isMe ? (
                  <button
                    type="button"
                    onClick={() => setEditingOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit Profile</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFollow}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        profile.is_following
                          ? 'border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200'
                          : 'bg-violet-600 text-white hover:bg-violet-500'
                      }`}
                    >
                      {profile.is_following ? 'Following' : 'Follow'}
                    </button>
                    <button
                      type="button"
                      onClick={handleMessage}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Message</span>
                    </button>
                    {user && (
                      <button
                        type="button"
                        onClick={() => setReportTarget({ type: 'user', id: profile.id, label: `@${profile.username}` })}
                        title="Report user"
                        className="p-2 rounded-lg border border-slate-200 dark:border-white/15 text-slate-400 hover:text-amber-500"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  aria-label="Copy profile link"
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    notifyToast('success', 'Profile URL copied.');
                  }}
                  className="p-2 rounded-lg border border-slate-200 dark:border-white/15 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <Share2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {profile.bio && (
              <p className="mt-4 text-sm text-slate-700 dark:text-slate-300 max-w-3xl leading-relaxed">{profile.bio}</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {profile.city ? `${profile.city}, ${profile.country}` : profile.country}
              </span>
              <span>Joined {new Date(profile.created_at + 'Z').toLocaleDateString()}</span>
              {profile.github_url && (
                <a href={profile.github_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-500 hover:underline">
                  <ExternalLink className="h-3 w-3" /> GitHub
                </a>
              )}
              {profile.linkedin_url && (
                <a href={profile.linkedin_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-500 hover:underline">
                  <ExternalLink className="h-3 w-3" /> LinkedIn
                </a>
              )}
              {profile.portfolio_url && (
                <a href={profile.portfolio_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-500 hover:underline">
                  <Globe className="h-3 w-3" /> Portfolio
                </a>
              )}
            </div>

            {/* Profile Statistics */}
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-white/[0.06] grid grid-cols-3 sm:grid-cols-6 gap-3 sm:gap-4">
              <button type="button" onClick={() => setListModal('followers')} className="text-left hover:opacity-80">
                <p className="text-base font-display font-bold tabular-nums">{profile.stats.followers}</p>
                <p className="text-xs text-slate-500">Followers</p>
              </button>
              <button type="button" onClick={() => setListModal('following')} className="text-left hover:opacity-80">
                <p className="text-base font-display font-bold tabular-nums">{profile.stats.following}</p>
                <p className="text-xs text-slate-500">Following</p>
              </button>
              <div>
                <p className="text-base font-display font-bold tabular-nums">{profile.stats.posts}</p>
                <p className="text-xs text-slate-500">Posts</p>
              </div>
              <div>
                <p className="text-base font-display font-bold tabular-nums">{profile.stats.projects}</p>
                <p className="text-xs text-slate-500">Projects</p>
              </div>
              <div>
                <p className="text-base font-display font-bold tabular-nums">{profile.stats.answers}</p>
                <p className="text-xs text-slate-500">Contributions</p>
              </div>
              <div>
                <p className="text-base font-display font-bold tabular-nums">{profile.stats.communities}</p>
                <p className="text-xs text-slate-500">Communities</p>
              </div>
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#111520] w-full sm:w-fit max-w-full">
          {(['overview', 'projects', 'posts', 'skills', 'activity'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex-1 sm:flex-initial text-center px-2.5 sm:px-4 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab
                  ? 'bg-white dark:bg-[#1B2234] text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab Views */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-sm font-display font-semibold">Technical Skills & Interests</h3>
              <p className="text-xs text-slate-500">Skills</p>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {profile.skills?.length ? profile.skills.join(' · ') : 'No skills listed yet.'}
              </p>
              <p className="text-xs text-slate-500 pt-2">Interests</p>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {profile.interests?.length ? profile.interests.join(' · ') : 'No interests selected.'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 space-y-3">
              <h3 className="text-sm font-display font-semibold">Recent Projects</h3>
              {projects.length === 0 ? (
                <p className="text-sm text-slate-500">No published projects yet.</p>
              ) : (
                <div className="space-y-3">
                  {projects.slice(0, 3).map((pr) => (
                    <Link key={pr.id} to="/projects" className="block border-t border-slate-200 dark:border-white/[0.06] pt-2.5 first:border-0 first:pt-0">
                      <p className="text-sm font-semibold hover:text-violet-600 dark:hover:text-violet-400">{pr.title}</p>
                      <p className="text-xs text-slate-500">{pr.category} · {pr.status}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'projects' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.length === 0 ? (
              <p className="text-sm text-slate-500">No projects published yet.</p>
            ) : (
              projects.map((pr) => (
                <div key={pr.id} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5">
                  <p className="text-xs text-slate-500">{pr.category} · {pr.status}</p>
                  <h3 className="mt-1 text-base font-display font-semibold">{pr.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{pr.description}</p>
                  <p className="mt-2 text-xs text-slate-500">{pr.technologies.join(' · ')}</p>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'posts' && (
          <div className="space-y-4">
            {posts.length === 0 ? (
              <p className="text-sm text-slate-500">No posts published yet.</p>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onUpdated={(u) => setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)))}
                  onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                  onReport={setReportTarget}
                />
              ))
            )}
          </div>
        )}

        {activeTab === 'skills' && (
          <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6 space-y-4">
            <h3 className="text-base font-display font-semibold">Stack & Capabilities</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">Core Skills</p>
                <ul className="space-y-1.5 text-sm">
                  {(profile.skills || []).map((s: string) => (
                    <li key={s}>· {s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">Programming Interests</p>
                <ul className="space-y-1.5 text-sm">
                  {(profile.interests || []).map((i: string) => (
                    <li key={i}>· {i}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'activity' && (
          <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6 space-y-3">
            <h3 className="text-base font-display font-semibold">Recent Activity</h3>
            <p className="text-sm text-slate-500">
              Published {profile.stats.posts} posts, {profile.stats.projects} projects, and {profile.stats.answers} Q&A
              contributions across {profile.stats.communities} communities.
            </p>
          </div>
        )}
      </div>

      {/* Followers / Following Modal */}
      {listModal && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-5 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-display font-semibold capitalize">{listModal}</h3>
              <button type="button" onClick={() => setListModal(null)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {(listModal === 'followers' ? profile.followers : profile.following).length === 0 ? (
                <p className="text-xs text-slate-500">No accounts yet.</p>
              ) : (
                (listModal === 'followers' ? profile.followers : profile.following).map((u: any) => (
                  <Link
                    key={u.id}
                    to={`/profile/${u.username}`}
                    onClick={() => setListModal(null)}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    <Avatar name={u.full_name} src={u.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{u.full_name}</p>
                      <p className="text-xs text-slate-500 truncate">@{u.username} · {u.country}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editingOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <form
            onSubmit={saveEdit}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-semibold">Edit Developer Profile</h3>
              <button type="button" onClick={() => setEditingOpen(false)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={editForm.full_name}
              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
              placeholder="Full Name"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              value={editForm.bio}
              onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
              placeholder="Biography"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={editForm.country}
                onChange={(e) => setEditForm({ ...editForm, country: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
              >
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="text"
                value={editForm.city}
                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                placeholder="City"
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
              />
            </div>
            <select
              value={editForm.experience_level}
              onChange={(e) => setEditForm({ ...editForm, experience_level: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            >
              {EXPERIENCE_LEVELS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
            <input
              type="text"
              value={editForm.skills}
              onChange={(e) => setEditForm({ ...editForm, skills: e.target.value })}
              placeholder="Skills (comma-separated)"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <input
              type="url"
              value={editForm.github_url}
              onChange={(e) => setEditForm({ ...editForm, github_url: e.target.value })}
              placeholder="GitHub URL"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <input
              type="url"
              value={editForm.linkedin_url}
              onChange={(e) => setEditForm({ ...editForm, linkedin_url: e.target.value })}
              placeholder="LinkedIn URL"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <input
              type="url"
              value={editForm.portfolio_url}
              onChange={(e) => setEditForm({ ...editForm, portfolio_url: e.target.value })}
              placeholder="Portfolio URL"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingOpen(false)} className="px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white">
                Save Profile
              </button>
            </div>
          </form>
        </div>
      )}

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </AppShell>
  );
}
