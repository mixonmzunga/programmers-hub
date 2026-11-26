import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MessageSquare, Search, Users } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { Avatar } from '../../components/common/Avatar';
import { EmptyState } from '../../components/common/EmptyState';
import { COUNTRIES } from '../../types';

export function ExplorePage() {
  const { user, onlineUserIds, notifyToast } = useAuth();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const initialQ = params.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [country, setCountry] = useState('All');
  const [skill, setSkill] = useState('');
  const [developers, setDevelopers] = useState<any[]>([]);
  const [searchResults, setSearchResults] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<'developers' | 'global'>(initialQ ? 'global' : 'developers');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = params.get('q') || '';
    setQuery(q);
    if (q) setActiveTab('global');
  }, [params]);

  useEffect(() => {
    setLoading(true);
    if (activeTab === 'global' && query.trim()) {
      apiRequest<any>(`/api/search?q=${encodeURIComponent(query.trim())}`)
        .then(setSearchResults)
        .catch(() => {})
        .finally(() => setLoading(false));
    } else {
      const p = new URLSearchParams();
      if (query.trim()) p.set('q', query.trim());
      if (country !== 'All') p.set('country', country);
      if (skill.trim()) p.set('skill', skill.trim());
      apiRequest<{ developers: any[] }>(`/api/profiles?${p.toString()}`)
        .then((res) => setDevelopers(res.developers))
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  }, [activeTab, query, country, skill]);

  const handleFollow = async (devId: string) => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/follows/${devId}`, { method: 'POST' });
      setDevelopers((prev) => prev.map((d) => (d.id === devId ? { ...d, is_following: res.following } : d)));
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleMessage = async (devId: string) => {
    if (!user) {
      navigate('/auth/signin');
      return;
    }
    try {
      const res = await apiRequest<{ conversationId: string }>('/api/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: devId }),
      });
      navigate(`/messages?conversation=${res.conversationId}`);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  return (
    <AppShell title="Explore & Global Search">
      <div className="space-y-5">
        {/* Search & Filters */}
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (e.target.value.trim()) setParams({ q: e.target.value });
                  else setParams({});
                }}
                placeholder="Search developers, posts, projects, communities, Q&A, opportunities..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-9 pr-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D12] w-full md:w-auto max-w-full overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('developers')}
                className={`flex-1 md:flex-none px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === 'developers'
                    ? 'bg-white dark:bg-[#1B2234] text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                Developers Directory
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('global')}
                className={`flex-1 md:flex-none px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === 'global'
                    ? 'bg-white dark:bg-[#1B2234] text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                Global Search
              </button>
            </div>
          </div>

          {activeTab === 'developers' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                <option value="All">All Countries</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="Filter by technology (e.g. Python, React, Flutter)"
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              />
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-xl bg-white dark:bg-[#111520] border border-slate-200 dark:border-white/[0.06] animate-pulse" />
            ))}
          </div>
        ) : activeTab === 'global' && query.trim() && searchResults ? (
          <div className="space-y-6">
            {[
              { title: 'Developers', items: searchResults.developers, render: (d: any) => (
                <Link key={d.id} to={`/profile/${d.username}`} className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <Avatar name={d.full_name} src={d.avatar_url} size="sm" />
                  <div>
                    <p className="text-sm font-semibold">{d.full_name}</p>
                    <p className="text-xs text-slate-500">@{d.username} · {d.country}</p>
                  </div>
                </Link>
              )},
              { title: 'Posts', items: searchResults.posts, render: (p: any) => (
                <Link key={p.id} to="/feed" className="block p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <p className="text-sm font-semibold">{p.title || p.content.slice(0, 80)}</p>
                  <p className="text-xs text-slate-500">@{p.author_username} · {p.category}</p>
                </Link>
              )},
              { title: 'Projects', items: searchResults.projects, render: (pr: any) => (
                <Link key={pr.id} to="/projects" className="block p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <p className="text-sm font-semibold">{pr.title}</p>
                  <p className="text-xs text-slate-500">@{pr.owner_username} · {pr.category} · {pr.status}</p>
                </Link>
              )},
              { title: 'Communities', items: searchResults.communities, render: (c: any) => (
                <Link key={c.id} to={`/communities/${c.slug}`} className="block p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className="text-xs text-slate-500">{c.category}</p>
                </Link>
              )},
              { title: 'Questions', items: searchResults.questions, render: (qItem: any) => (
                <Link key={qItem.id} to="/questions" className="block p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <p className="text-sm font-semibold">{qItem.title}</p>
                </Link>
              )},
              { title: 'Opportunities', items: searchResults.opportunities, render: (o: any) => (
                <Link key={o.id} to="/opportunities" className="block p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <p className="text-sm font-semibold">{o.title} · {o.organization}</p>
                  <p className="text-xs text-slate-500">{o.opportunity_type} · {o.location}</p>
                </Link>
              )},
              { title: 'Resources', items: searchResults.resources, render: (r: any) => (
                <Link key={r.id} to="/resources" className="block p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <p className="text-sm font-semibold">{r.title}</p>
                  <p className="text-xs text-slate-500">{r.category_name} · {r.resource_type}</p>
                </Link>
              )},
            ].map((section) =>
              section.items?.length > 0 ? (
                <section
                  key={section.title}
                  className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4"
                >
                  <h2 className="text-sm font-display font-semibold mb-2">
                    {section.title} ({section.items.length})
                  </h2>
                  <div className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                    {section.items.map(section.render)}
                  </div>
                </section>
              ) : null
            )}
          </div>
        ) : developers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No developers found"
            description="Adjust your country or technology filter, or invite fellow programmers to join."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {developers.map((dev) => (
              <div
                key={dev.id}
                className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0"
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/profile/${dev.username}`} className="flex items-center gap-3 min-w-0">
                      <Avatar name={dev.full_name} src={dev.avatar_url} size="md" isOnline={onlineUserIds.has(dev.id)} />
                      <div className="min-w-0">
                        <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white truncate">
                          {dev.full_name}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          @{dev.username} · {dev.country}
                        </p>
                      </div>
                    </Link>
                  </div>
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 break-words">
                    {dev.bio || `${dev.experience_level} developer`}
                  </p>
                  {dev.skills?.length > 0 && (
                    <p className="mt-2 text-xs text-slate-500 truncate">
                      {dev.skills.slice(0, 5).join(' · ')}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 tabular-nums">
                    {dev.followers_count} followers · {dev.projects_count} projects
                  </span>
                  {user?.id !== dev.id && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMessage(dev.id)}
                        title="Send Message"
                        className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFollow(dev.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                          dev.is_following
                            ? 'border border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                            : 'bg-violet-600 text-white hover:bg-violet-500'
                        }`}
                      >
                        {dev.is_following ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
