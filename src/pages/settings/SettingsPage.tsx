import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';

export function SettingsPage() {
  const { user, theme, toggleTheme, notifyToast, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [privacy, setPrivacy] = useState({
    show_online_status: user?.settings?.show_online_status !== 0,
    allow_direct_messages: user?.settings?.allow_direct_messages !== 0,
    profile_visibility: user?.settings?.profile_visibility || 'public',
  });

  const [notifPrefs, setNotifPrefs] = useState({
    in_app_follows: true,
    in_app_likes: true,
    in_app_comments: true,
    in_app_messages: true,
    in_app_answers: true,
    in_app_announcements: true,
    email_digest: false,
  });

  const [passForm, setPassForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const savePrivacy = async () => {
    try {
      await apiRequest('/api/settings', { method: 'PATCH', body: JSON.stringify({ ...privacy, theme }) });
      await refreshUser();
      notifyToast('success', 'Privacy settings saved.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const saveNotifs = async () => {
    try {
      await apiRequest('/api/notification-preferences', { method: 'PATCH', body: JSON.stringify(notifPrefs) });
      notifyToast('success', 'Notification preferences updated.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', { method: 'POST', body: JSON.stringify(passForm) });
      setPassForm({ current_password: '', new_password: '', confirm_password: '' });
      notifyToast('success', 'Password changed.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const confirmDeleteAccount = async () => {
    try {
      await apiRequest('/api/auth/delete-account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      await logout();
      notifyToast('info', 'Your account has been permanently deleted.');
      navigate('/');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  return (
    <AppShell title="Settings">
      <div className="max-w-3xl space-y-6">
        {/* Appearance */}
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-semibold">Interface Theme</h2>
            <p className="text-xs text-slate-500 mt-0.5">Current mode: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="self-start sm:self-auto rounded-lg border border-slate-300 dark:border-white/15 px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
          </button>
        </section>

        {/* Privacy */}
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-display font-semibold">Privacy Controls</h2>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Show online status indicator</span>
            <input
              type="checkbox"
              checked={privacy.show_online_status}
              onChange={(e) => setPrivacy({ ...privacy, show_online_status: e.target.checked })}
              className="shrink-0"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Allow direct messages from community members</span>
            <input
              type="checkbox"
              checked={privacy.allow_direct_messages}
              onChange={(e) => setPrivacy({ ...privacy, allow_direct_messages: e.target.checked })}
              className="shrink-0"
            />
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
            <span>Profile visibility</span>
            <select
              value={privacy.profile_visibility}
              onChange={(e) => setPrivacy({ ...privacy, profile_visibility: e.target.value as any })}
              className="w-full sm:w-auto rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-1.5 text-xs"
            >
              <option value="public">Public</option>
              <option value="members">Registered Members Only</option>
              <option value="private">Private</option>
            </select>
          </div>
          <button type="button" onClick={savePrivacy} className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap">
            Save Privacy Settings
          </button>
        </section>

        {/* Notification Preferences */}
        <section className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-3">
          <h2 className="text-base font-display font-semibold">Notification Preferences</h2>
          {[
            ['in_app_follows', 'New followers'],
            ['in_app_likes', 'Post & project likes'],
            ['in_app_comments', 'Comments & replies'],
            ['in_app_messages', 'Private & group messages'],
            ['in_app_answers', 'Answers to questions'],
            ['in_app_announcements', 'Platform announcements'],
            ['email_digest', 'Email digest (requires server SMTP)'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-3 text-sm">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={(notifPrefs as any)[key]}
                onChange={(e) => setNotifPrefs({ ...notifPrefs, [key]: e.target.checked })}
                className="shrink-0"
              />
            </label>
          ))}
          <button type="button" onClick={saveNotifs} className="mt-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap">
            Save Preferences
          </button>
        </section>

        {/* Security */}
        <form onSubmit={changePassword} className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 sm:p-6 space-y-3">
          <h2 className="text-base font-display font-semibold">Change Password</h2>
          <input
            type="password"
            required
            value={passForm.current_password}
            onChange={(e) => setPassForm({ ...passForm, current_password: e.target.value })}
            placeholder="Current password"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              required
              minLength={8}
              value={passForm.new_password}
              onChange={(e) => setPassForm({ ...passForm, new_password: e.target.value })}
              placeholder="New password"
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={passForm.confirm_password}
              onChange={(e) => setPassForm({ ...passForm, confirm_password: e.target.value })}
              placeholder="Confirm new password"
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
          </div>
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap">
            Update Password
          </button>
        </form>

        {/* Danger Zone */}
        <section className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 sm:p-6 space-y-3">
          <h2 className="text-base font-display font-semibold text-red-600 dark:text-red-400">Delete Account</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Permanently remove your profile, posts, projects, and community memberships. This cannot be undone.
          </p>
          <input
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Enter password to confirm deletion"
            className="w-full max-w-full sm:max-w-xs rounded-lg border border-red-500/30 bg-white dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
          <div>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              disabled={!deletePassword}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap"
            >
              Delete My Account
            </button>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Confirm Account Deletion"
        message="Are you sure you want to permanently delete your Programmers Hub account and all associated data?"
        confirmLabel="Delete Permanently"
        danger
        onConfirm={confirmDeleteAccount}
        onCancel={() => setDeleteOpen(false)}
      />
    </AppShell>
  );
}
