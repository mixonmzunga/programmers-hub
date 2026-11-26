import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Briefcase, ExternalLink, Flag, Plus, Search, Share2, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/common/EmptyState';
import { ReportModal } from '../../components/common/ReportModal';
import { OPPORTUNITY_TYPES } from '../../types';

export function OpportunitiesPage() {
  const { user, notifyToast } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [typeFilter, setTypeFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [reportTarget, setReportTarget] = useState<{ type: string; id: string; label?: string } | null>(null);
  const [form, setForm] = useState({
    title: '',
    organization: '',
    description: '',
    opportunity_type: 'Full-time',
    required_skills: '',
    location: 'Remote',
    work_mode: 'Remote',
    application_url: '',
    deadline: '',
  });

  const load = useCallback(async () => {
    const p = new URLSearchParams({ type: typeFilter, q: search });
    const res = await apiRequest<{ opportunities: any[] }>(`/api/opportunities?${p.toString()}`);
    setItems(res.opportunities);
  }, [typeFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/opportunities', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          required_skills: form.required_skills.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setCreateOpen(false);
      setForm({
        title: '',
        organization: '',
        description: '',
        opportunity_type: 'Full-time',
        required_skills: '',
        location: 'Remote',
        work_mode: 'Remote',
        application_url: '',
        deadline: '',
      });
      notifyToast('success', 'Opportunity published.');
      load();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const toggleBookmark = async (id: string) => {
    if (!user) return;
    const res = await apiRequest<{ bookmarked: boolean }>('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify({ target_type: 'opportunity', target_id: id }),
    });
    setItems((prev) => prev.map((o) => (o.id === id ? { ...o, bookmarked_by_me: res.bookmarked } : o)));
  };

  const apply = async (id: string) => {
    if (!user) return;
    await apiRequest(`/api/opportunities/${id}/apply`, { method: 'POST', body: JSON.stringify({ note: '' }) });
    setItems((prev) => prev.map((o) => (o.id === id ? { ...o, applied_by_me: true } : o)));
    notifyToast('success', 'Interest recorded and publisher notified.');
  };

  return (
    <AppShell title="Opportunities & Collaboration">
      <div className="max-w-5xl space-y-5">
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="flex flex-col sm:flex-row flex-1 gap-3 min-w-0">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search jobs, hackathons, collaborations..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full sm:w-auto rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
            >
              <option value="All">All Types</option>
              {OPPORTUNITY_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" /> Post Opportunity
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No opportunities listed yet"
            description="Publish freelance contracts, engineering roles, internships, hackathons, or co-founder collaboration requests."
            actionLabel={user ? 'Post Opportunity' : undefined}
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map((o) => (
              <article key={o.id} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {o.opportunity_type} · {o.work_mode} · {o.location}
                  </p>
                  <h3 className="mt-1 text-base font-display font-semibold">{o.title}</h3>
                  <p className="text-xs font-medium text-violet-400">{o.organization}</p>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-3">{o.description}</p>
                  {o.required_skills?.length > 0 && (
                    <p className="mt-2 text-xs font-mono text-slate-500">{o.required_skills.join(' · ')}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(o)}
                    className="rounded-lg border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    Details
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(window.location.href);
                        notifyToast('success', 'Opportunity link copied.');
                      }}
                      className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    {user && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(o.id)}
                          className={`p-1.5 ${o.bookmarked_by_me ? 'text-violet-400' : 'text-slate-400'}`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${o.bookmarked_by_me ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setReportTarget({ type: 'opportunity', id: o.id, label: o.title })}
                          className="p-1.5 text-slate-400 hover:text-amber-400"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <form onSubmit={handleCreate} className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-3 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-semibold">Publish Opportunity</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Role or opportunity title"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={form.organization}
              onChange={(e) => setForm({ ...form, organization: e.target.value })}
              placeholder="Organization or project name"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={form.opportunity_type}
                onChange={(e) => setForm({ ...form, opportunity_type: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                {OPPORTUNITY_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <select
                value={form.work_mode}
                onChange={(e) => setForm({ ...form, work_mode: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                <option value="Remote">Remote</option>
                <option value="Onsite">Onsite</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Location (e.g. Lilongwe / Remote)"
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              value={form.required_skills}
              onChange={(e) => setForm({ ...form, required_skills: e.target.value })}
              placeholder="Required skills (comma-separated)"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={form.application_url}
              onChange={(e) => setForm({ ...form, application_url: e.target.value })}
              placeholder="Application URL (https://...) or email"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <textarea
              rows={4}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Role responsibilities, compensation/prizes, and expectations..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
            />
            <button type="submit" className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white">
              Publish Listing
            </button>
          </form>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">{selected.opportunity_type} · {selected.work_mode} · {selected.location}</p>
                <h3 className="text-lg sm:text-xl font-display font-bold mt-1">{selected.title}</h3>
                <p className="text-sm text-violet-600 dark:text-violet-400">{selected.organization}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1 shrink-0"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">{selected.description}</p>
            {selected.deadline && <p className="text-xs text-slate-500">Deadline: {selected.deadline}</p>}
            <div className="flex flex-wrap gap-3 pt-2">
              {selected.application_url.startsWith('http') ? (
                <a
                  href={selected.application_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Apply Externally
                </a>
              ) : (
                <span className="text-xs text-slate-700 dark:text-slate-300">Contact: {selected.application_url}</span>
              )}
              {user && !selected.applied_by_me && (
                <button
                  type="button"
                  onClick={() => apply(selected.id)}
                  className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Express Interest
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </AppShell>
  );
}
