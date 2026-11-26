import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Bookmark, ExternalLink, Plus, Search, Upload, X } from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { CodeBlock } from '../../components/common/CodeBlock';
import { EmptyState } from '../../components/common/EmptyState';
import { RESOURCE_CATEGORIES } from '../../types';

const RESOURCE_TYPES = ['All', 'Tutorial', 'Documentation', 'PDF', 'Video', 'Code Snippet', 'External Link'];

export function ResourcesPage() {
  const { user, notifyToast } = useAuth();
  const [resources, setResources] = useState<any[]>([]);
  const [category, setCategory] = useState('All');
  const [resType, setResType] = useState('All');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category_name: 'Web Development',
    resource_type: 'Tutorial',
    url: '',
    code_snippet: '',
  });

  const load = useCallback(async () => {
    const p = new URLSearchParams({ category, type: resType, q: search });
    const res = await apiRequest<{ resources: any[] }>(`/api/resources?${p.toString()}`);
    setResources(res.resources);
  }, [category, resType, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadFile(file);
      setForm((f) => ({ ...f, url: uploaded.url }));
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ status: string }>('/api/resources', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setCreateOpen(false);
      setForm({ title: '', description: '', category_name: 'Web Development', resource_type: 'Tutorial', url: '', code_snippet: '' });
      notifyToast(
        'success',
        res.status === 'pending' ? 'Submitted for moderator approval.' : 'Learning resource published.'
      );
      load();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const toggleBookmark = async (id: string) => {
    if (!user) return;
    const res = await apiRequest<{ bookmarked: boolean }>('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify({ target_type: 'resource', target_id: id }),
    });
    setResources((prev) => prev.map((r) => (r.id === id ? { ...r, bookmarked_by_me: res.bookmarked } : r)));
  };

  return (
    <AppShell title="Learning Resources">
      <div className="max-w-5xl space-y-5">
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 flex-1 gap-3">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tutorials, docs, PDFs..."
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-8 pr-3 py-2 text-xs"
                />
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                <option value="All">All Categories</option>
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={resType}
                onChange={(e) => setResType(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                {RESOURCE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            {user && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 w-full lg:w-auto"
              >
                <Plus className="h-3.5 w-3.5" /> Submit Resource
              </button>
            )}
          </div>
        </div>

        {resources.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No learning resources yet"
            description="Share programming tutorials, official documentation links, PDFs, or reusable code snippets."
            actionLabel={user ? 'Submit Resource' : undefined}
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {resources.map((r) => (
              <article key={r.id} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">{r.category_name} · {r.resource_type}</p>
                  <h3 className="mt-1 text-base font-display font-semibold">{r.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-3">{r.description}</p>
                </div>
                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSelected(r)}
                    className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                  >
                    Open Resource
                  </button>
                  {user && (
                    <button
                      type="button"
                      onClick={() => toggleBookmark(r.id)}
                      className={r.bookmarked_by_me ? 'text-violet-400' : 'text-slate-400'}
                    >
                      <Bookmark className={`h-4 w-4 ${r.bookmarked_by_me ? 'fill-current' : ''}`} />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <form onSubmit={handleSubmit} className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-3 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-semibold">Submit Learning Resource</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Resource title"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={form.category_name}
                onChange={(e) => setForm({ ...form, category_name: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={form.resource_type}
                onChange={(e) => setForm({ ...form, resource_type: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              >
                {RESOURCE_TYPES.filter((t) => t !== 'All').map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What will developers learn from this resource?"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="External URL (https://...) or upload PDF"
                className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              />
              <label className="inline-flex items-center justify-center gap-1 cursor-pointer rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/5 shrink-0">
                <Upload className="h-3.5 w-3.5" /> PDF
                <input type="file" accept=".pdf,.txt,.zip" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
            <textarea
              rows={3}
              value={form.code_snippet}
              onChange={(e) => setForm({ ...form, code_snippet: e.target.value })}
              placeholder="Optional reference code snippet..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-950 text-slate-100 p-3 text-xs font-mono"
            />
            <button type="submit" className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white">
              Submit Resource
            </button>
          </form>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">{selected.category_name} · {selected.resource_type}</p>
                <h3 className="text-lg sm:text-xl font-display font-bold mt-1">{selected.title}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1 shrink-0"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{selected.description}</p>
            {selected.code_snippet && <CodeBlock code={selected.code_snippet} />}
            {selected.url && (
              <a
                href={selected.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Link / Download
              </a>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
