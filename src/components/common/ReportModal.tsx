import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

export function ReportModal({
  target,
  onClose,
}: {
  target: { type: string; id: string; label?: string } | null;
  onClose: () => void;
}) {
  const { notifyToast } = useAuth();
  const [reason, setReason] = useState('Spam or misleading content');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          target_type: target.type,
          target_id: target.id,
          reason,
          details,
        }),
      });
      notifyToast('success', 'Report submitted to platform moderators.');
      onClose();
    } catch (err: any) {
      notifyToast('error', err.message || 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-6 my-auto max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-display font-semibold text-slate-900 dark:text-white">
            Report {target.type}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
        {target.label && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">{target.label}</p>
        )}

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option>Spam or misleading content</option>
              <option>Harassment or abusive conduct</option>
              <option>Plagiarism or unauthorized code</option>
              <option>Fraudulent job or scam listing</option>
              <option>Security vulnerability or malware</option>
              <option>Other policy violation</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Additional context
            </label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide details for our moderation team..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-white/10 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
