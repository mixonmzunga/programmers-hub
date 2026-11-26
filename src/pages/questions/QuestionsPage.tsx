import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, CheckCircle2, HelpCircle, Plus, Search, Upload, X } from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { CodeBlock } from '../../components/common/CodeBlock';
import { EmptyState } from '../../components/common/EmptyState';
import type { QuestionItem } from '../../types';

export function QuestionsPage() {
  const { user, notifyToast } = useAuth();
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [filter, setFilter] = useState<'latest' | 'trending' | 'unanswered' | 'most_answered'>('latest');
  const [tagFilter, setTagFilter] = useState('');
  const [search, setSearch] = useState('');
  const [askOpen, setAskOpen] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState<any>(null);
  const [answers, setAnswers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [qForm, setQForm] = useState({
    title: '',
    body: '',
    code_snippet: '',
    code_language: 'typescript',
    tags: '',
    screenshot_url: '',
  });
  const [ansBody, setAnsBody] = useState('');
  const [ansCode, setAnsCode] = useState('');
  const [commentByAns, setCommentByAns] = useState<Record<string, string>>({});

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ filter, tag: tagFilter, q: search });
      const res = await apiRequest<{ questions: QuestionItem[] }>(`/api/questions?${p.toString()}`);
      setQuestions(res.questions);
    } catch {}
    setLoading(false);
  }, [filter, tagFilter, search]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const openQuestion = async (id: string) => {
    const res = await apiRequest<{ question: any; answers: any[] }>(`/api/questions/${id}`);
    setSelectedQuestion(res.question);
    setAnswers(res.answers);
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ id: string }>('/api/questions', {
        method: 'POST',
        body: JSON.stringify({
          ...qForm,
          tags: qForm.tags.split(',').map((t) => t.trim()).filter(Boolean),
        }),
      });
      setAskOpen(false);
      setQForm({ title: '', body: '', code_snippet: '', code_language: 'typescript', tags: '', screenshot_url: '' });
      notifyToast('success', 'Question posted.');
      await loadQuestions();
      openQuestion(res.id);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const submitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuestion || !ansBody.trim()) return;
    try {
      await apiRequest(`/api/questions/${selectedQuestion.id}/answers`, {
        method: 'POST',
        body: JSON.stringify({ body: ansBody, code_snippet: ansCode }),
      });
      setAnsBody('');
      setAnsCode('');
      notifyToast('success', 'Answer submitted.');
      openQuestion(selectedQuestion.id);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const voteAnswer = async (answerId: string, vote: 1 | -1) => {
    if (!user) return;
    await apiRequest(`/api/answers/${answerId}/vote`, { method: 'POST', body: JSON.stringify({ vote }) });
    openQuestion(selectedQuestion.id);
  };

  const acceptAnswer = async (answerId: string) => {
    await apiRequest(`/api/questions/${selectedQuestion.id}/accept/${answerId}`, { method: 'POST' });
    openQuestion(selectedQuestion.id);
    loadQuestions();
  };

  const commentOnAnswer = async (answerId: string) => {
    const content = (commentByAns[answerId] || '').trim();
    if (!content) return;
    await apiRequest(`/api/answers/${answerId}/comments`, { method: 'POST', body: JSON.stringify({ content }) });
    setCommentByAns((prev) => ({ ...prev, [answerId]: '' }));
    openQuestion(selectedQuestion.id);
  };

  const handleUploadScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await uploadFile(file);
    setQForm((f) => ({ ...f, screenshot_url: res.url }));
  };

  return (
    <AppShell title="Questions & Answers">
      <div className="max-w-5xl space-y-5">
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D12] w-full sm:w-auto max-w-full overflow-x-auto">
              {[
                { id: 'latest', label: 'Latest' },
                { id: 'trending', label: 'Trending' },
                { id: 'unanswered', label: 'Unanswered' },
                { id: 'most_answered', label: 'Most Answered' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id as any)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    filter === t.id ? 'bg-white dark:bg-[#1B2234] text-slate-900 dark:text-white' : 'text-slate-500'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {user && (
              <button
                type="button"
                onClick={() => setAskOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0 w-full sm:w-auto"
              >
                <Plus className="h-3.5 w-3.5" /> Ask Question
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search technical questions..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              placeholder="Filter by technology tag (e.g. typescript, sql)"
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <div className="h-48 rounded-xl bg-white dark:bg-[#111520] animate-pulse" />
        ) : questions.length === 0 ? (
          <EmptyState
            icon={HelpCircle}
            title="No technical questions yet"
            description="Ask the community about debugging, architecture, databases, or frameworks."
            actionLabel={user ? 'Ask First Question' : undefined}
            onAction={() => setAskOpen(true)}
          />
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/[0.08] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520]">
            {questions.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => openQuestion(q.id)}
                className="w-full text-left p-4 sm:p-5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>@{q.author_username}</span>
                    <span>·</span>
                    <span className="tabular-nums">{q.answers_count} answers</span>
                    <span>·</span>
                    <span className="tabular-nums">{q.views_count} views</span>
                    {q.accepted_answer_id && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-500 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Solved
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">{q.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">{q.body}</p>
                  {q.tags?.length > 0 && (
                    <p className="text-xs font-mono text-slate-500 break-words">{q.tags.map((t) => `#${t}`).join(' · ')}</p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Ask Question Modal */}
      {askOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <form onSubmit={handleAsk} className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-3 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-semibold">Ask a Technical Question</h3>
              <button type="button" onClick={() => setAskOpen(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>
            <input
              type="text"
              required
              value={qForm.title}
              onChange={(e) => setQForm({ ...qForm, title: e.target.value })}
              placeholder="Summarize your technical question clearly"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <textarea
              rows={4}
              required
              value={qForm.body}
              onChange={(e) => setQForm({ ...qForm, body: e.target.value })}
              placeholder="Explain what you tried, expected behavior, and error messages..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
            />
            <textarea
              rows={4}
              value={qForm.code_snippet}
              onChange={(e) => setQForm({ ...qForm, code_snippet: e.target.value })}
              placeholder="Optional reproducible code snippet..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-950 p-3 text-xs font-mono text-slate-100"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={qForm.tags}
                onChange={(e) => setQForm({ ...qForm, tags: e.target.value })}
                placeholder="Tags: react, postgres, node"
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-xs"
              />
              <label className="inline-flex items-center justify-center gap-1.5 cursor-pointer rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/5">
                <Upload className="h-3.5 w-3.5" />
                <span>{qForm.screenshot_url ? 'Screenshot Attached' : 'Attach Screenshot'}</span>
                <input type="file" accept="image/*" onChange={handleUploadScreenshot} className="hidden" />
              </label>
            </div>
            <button type="submit" className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white">
              Submit Question
            </button>
          </form>
        </div>
      )}

      {/* Question Detail & Answers Modal */}
      {selectedQuestion && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-5 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  Asked by{' '}
                  <Link to={`/profile/${selectedQuestion.author_username}`} className="text-violet-600 dark:text-violet-400 hover:underline">
                    @{selectedQuestion.author_username}
                  </Link>
                </p>
                <h2 className="mt-1 text-lg sm:text-xl font-display font-bold">{selectedQuestion.title}</h2>
              </div>
              <button type="button" onClick={() => setSelectedQuestion(null)} className="p-1 shrink-0"><X className="h-5 w-5" /></button>
            </div>

            <p className="text-sm whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300">
              {selectedQuestion.body}
            </p>
            {selectedQuestion.code_snippet && (
              <CodeBlock code={selectedQuestion.code_snippet} language={selectedQuestion.code_language} />
            )}
            {selectedQuestion.screenshot_url && (
              <img src={selectedQuestion.screenshot_url} alt="Question screenshot" className="max-h-72 rounded-lg border border-slate-200 dark:border-white/10" />
            )}

            <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-4">
              <h3 className="text-sm font-display font-semibold">{answers.length} Answers</h3>
              {answers.map((ans) => {
                const isAccepted = selectedQuestion.accepted_answer_id === ans.id;
                return (
                  <div
                    key={ans.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      isAccepted ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12]/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-center gap-1 pt-0.5">
                        <button type="button" onClick={() => voteAnswer(ans.id, 1)} className={ans.my_vote === 1 ? 'text-violet-400' : 'text-slate-500'}>
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <span className="text-xs font-mono tabular-nums font-semibold">{ans.score}</span>
                        <button type="button" onClick={() => voteAnswer(ans.id, -1)} className={ans.my_vote === -1 ? 'text-red-400' : 'text-slate-500'}>
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">@{ans.author_username}</span>
                          <div className="flex items-center gap-2">
                            {isAccepted && (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Accepted Answer
                              </span>
                            )}
                            {user?.id === selectedQuestion.author_id && !isAccepted && (
                              <button
                                type="button"
                                onClick={() => acceptAnswer(ans.id)}
                                className="text-xs text-emerald-400 hover:underline"
                              >
                                Accept Answer
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-sm whitespace-pre-wrap">{ans.body}</p>
                        {ans.code_snippet && <CodeBlock code={ans.code_snippet} />}

                        {ans.comments?.length > 0 && (
                          <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] space-y-1 text-xs text-slate-600 dark:text-slate-400">
                            {ans.comments.map((cm: any) => (
                              <p key={cm.id}>
                                <span className="font-semibold text-slate-800 dark:text-slate-300">@{cm.author_username}:</span> {cm.content}
                              </p>
                            ))}
                          </div>
                        )}
                        {user && (
                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={commentByAns[ans.id] || ''}
                              onChange={(e) => setCommentByAns((p) => ({ ...p, [ans.id]: e.target.value }))}
                              placeholder="Add comment on answer..."
                              className="flex-1 rounded border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0D12] px-2.5 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => commentOnAnswer(ans.id)}
                              className="text-xs text-violet-600 dark:text-violet-400 hover:underline"
                            >
                              Comment
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {user && (
                <form onSubmit={submitAnswer} className="space-y-3 pt-2">
                  <textarea
                    rows={3}
                    required
                    value={ansBody}
                    onChange={(e) => setAnsBody(e.target.value)}
                    placeholder="Write your solution or explanation..."
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] p-3 text-sm"
                  />
                  <textarea
                    rows={3}
                    value={ansCode}
                    onChange={(e) => setAnsCode(e.target.value)}
                    placeholder="Optional code solution..."
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-950 text-slate-100 p-3 text-xs font-mono"
                  />
                  <button type="submit" className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white">
                    Post Answer
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
