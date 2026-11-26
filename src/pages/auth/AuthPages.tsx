import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Eye, EyeOff, Upload } from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { COUNTRIES, EXPERIENCE_LEVELS, PROGRAMMING_INTERESTS, type ExperienceLevel, type UserProfile } from '../../types';

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0D12] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="border-b border-slate-200 dark:border-white/[0.08] px-4 sm:px-6 h-16 flex items-center justify-between">
        <BrandLogo to="/" size="sm" />
        <Link to="/" className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
          Back to Home
        </Link>
      </header>
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 sm:p-8">
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function SignUpPage() {
  const { setAuthSession, notifyToast } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<{ available?: boolean; reason?: string }>({});
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [country, setCountry] = useState('Malawi');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Intermediate');
  const [interests, setInterests] = useState<string[]>(['JavaScript', 'TypeScript', 'React']);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const clean = username.trim();
    if (clean.length < 3) {
      setUsernameStatus({});
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<{ available: boolean; reason?: string }>(`/api/auth/check-username?username=${encodeURIComponent(clean)}`)
        .then(setUsernameStatus)
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [username]);

  const toggleInterest = (item: string) => {
    setInterests((prev) => (prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]));
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadFile(file);
      setAvatarUrl(res.url);
    } catch (err: any) {
      notifyToast('error', err.message || 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (interests.length === 0) {
      setError('Select at least one programming interest.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: UserProfile; token: string; verificationToken?: string }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          username,
          email,
          password,
          confirm_password: confirmPassword,
          country,
          interests,
          experience_level: experienceLevel,
          avatar_url: avatarUrl,
        }),
      });
      setAuthSession(res.user, res.token);
      notifyToast('success', 'Welcome to Programmers Hub!');
      navigate('/auth/verify-email', { state: { verificationToken: res.verificationToken } });
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Join Programmers Hub"
      subtitle="Create your developer account to connect, share projects, and collaborate globally."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Chisomo Banda"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="chisomo_dev"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            {usernameStatus.available === true && (
              <p className="mt-1 text-[11px] text-emerald-500">Username available</p>
            )}
            {usernameStatus.available === false && (
              <p className="mt-1 text-[11px] text-red-400">{usernameStatus.reason || 'Username already taken'}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="developer@example.com"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Password</label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 pr-9 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Confirm Password</label>
            <input
              type={showPass ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Country</label>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            >
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Experience Level</label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            >
              {EXPERIENCE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
            Programming Interests ({interests.length} selected)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PROGRAMMING_INTERESTS.map((item) => {
              const selected = interests.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleInterest(item)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-violet-500 bg-violet-600/20 text-violet-600 dark:text-violet-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                  }`}
                >
                  {selected && <Check className="h-3 w-3" />}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Optional Profile Picture
          </label>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading...' : 'Choose Image'}</span>
              <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            </label>
            {avatarUrl && (
              <img src={avatarUrl} alt="Avatar preview" className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-white/15" />
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors disabled:opacity-50"
        >
          {submitting ? 'Creating Account...' : 'Create Developer Account'}
        </button>

        <p className="text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/auth/signin" className="text-violet-500 hover:underline font-medium">
            Sign In
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function SignInPage() {
  const { setAuthSession, notifyToast } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setAuthSession(res.user, res.token);
      notifyToast('success', `Welcome back, ${res.user.full_name}`);
      if (!res.user.profile_completed) {
        navigate('/auth/profile-setup');
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Sign In" subtitle="Access your Programmers Hub workspace, messages, and communities.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400">
            {error}
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Email or Username
          </label>
          <input
            type="text"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com or username"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Password</label>
            <Link to="/auth/forgot-password" className="text-xs text-violet-500 hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors disabled:opacity-50"
        >
          {loading ? 'Signing In...' : 'Sign In'}
        </button>
        <p className="text-center text-xs text-slate-500">
          New to Programmers Hub?{' '}
          <Link to="/auth/signup" className="text-violet-500 hover:underline font-medium">
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<{ message: string; resetToken?: string } | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ message: string; resetToken?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <AuthLayout title="Forgot Password" subtitle="Request a password recovery token for your account.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-sm text-red-400">{error}</div>}
        {result && (
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-sm text-emerald-700 dark:text-emerald-300 space-y-2">
            <p>{result.message}</p>
            {result.resetToken && (
              <p className="text-xs font-mono break-all">
                Recovery Token: {result.resetToken}{' '}
                <Link to={`/auth/reset-password?token=${encodeURIComponent(result.resetToken)}`} className="underline text-violet-600 dark:text-violet-300 ml-1">
                  Reset Now
                </Link>
              </p>
            )}
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>
        <button type="submit" className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white">
          Send Recovery Link
        </button>
      </form>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { notifyToast } = useAuth();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password, confirm_password: confirm }),
      });
      notifyToast('success', 'Password updated. You can sign in now.');
      navigate('/auth/signin');
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <AuthLayout title="Reset Password" subtitle="Set a new password for your Programmers Hub account.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-sm text-red-400">{error}</div>}
        <div>
          <label className="block text-xs font-medium mb-1">Recovery Token</label>
          <input
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">New Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Confirm New Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>
        <button type="submit" className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white">
          Reset Password
        </button>
      </form>
    </AuthLayout>
  );
}

export function VerifyEmailPage() {
  const { user, setAuthSession, notifyToast } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setVerifying(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      if (res.user) setAuthSession(res.user);
      notifyToast('success', 'Email verified!');
      navigate('/auth/profile-setup');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    try {
      const res = await apiRequest<{ verificationToken?: string }>('/api/auth/resend-verification', { method: 'POST' });
      if (res.verificationToken) setToken(res.verificationToken);
      notifyToast('success', 'Verification token issued.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  return (
    <AuthLayout title="Verify Your Email" subtitle="Confirm your email address or continue completing your developer profile.">
      <form onSubmit={handleVerify} className="space-y-4">
        {error && <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-sm text-red-400">{error}</div>}
        <div>
          <label className="block text-xs font-medium mb-1">Verification Token</label>
          <input
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste verification token"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm font-mono"
          />
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap gap-3">
          <button
            type="submit"
            disabled={verifying}
            className="flex-1 rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
          >
            {verifying ? 'Verifying...' : 'Verify Email'}
          </button>
          {user && (
            <button
              type="button"
              onClick={resend}
              className="rounded-lg border border-slate-200 dark:border-white/10 px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0"
            >
              Generate Token
            </button>
          )}
        </div>
        <div className="pt-2 text-center">
          <Link to="/auth/profile-setup" className="text-xs text-violet-600 dark:text-violet-400 hover:underline">
            Continue to Profile Setup
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}

export function ProfileSetupPage() {
  const { user, setAuthSession, notifyToast } = useAuth();
  const navigate = useNavigate();
  const [bio, setBio] = useState(user?.bio || '');
  const [city, setCity] = useState(user?.city || '');
  const [skillsInput, setSkillsInput] = useState((user?.skills || []).join(', '));
  const [githubUrl, setGithubUrl] = useState(user?.github_url || '');
  const [linkedinUrl, setLinkedinUrl] = useState(user?.linkedin_url || '');
  const [portfolioUrl, setPortfolioUrl] = useState(user?.portfolio_url || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const skills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile-setup', {
        method: 'POST',
        body: JSON.stringify({
          bio,
          city,
          skills,
          interests: user?.interests || [],
          github_url: githubUrl,
          linkedin_url: linkedinUrl,
          portfolio_url: portfolioUrl,
        }),
      });
      setAuthSession(res.user);
      notifyToast('success', 'Developer profile completed!');
      navigate('/dashboard');
    } catch (err: any) {
      notifyToast('error', err.message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthLayout title="Complete Profile Setup" subtitle="Add your bio, location, skills, and developer links before entering the hub.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium mb-1">Developer Bio</label>
          <textarea
            rows={3}
            required
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Full-stack developer in Lilongwe building offline-first web and mobile tools..."
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">City (optional)</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Lilongwe / Blantyre"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Core Skills (comma separated)</label>
            <input
              type="text"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              placeholder="TypeScript, React, PostgreSQL, Python"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">GitHub URL</label>
          <input
            type="url"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            placeholder="https://github.com/username"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">LinkedIn URL</label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://linkedin.com/in/username"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Portfolio URL</label>
            <input
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://yoursite.dev"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
        >
          {saving ? 'Saving Profile...' : 'Save & Enter Dashboard'}
        </button>
      </form>
    </AuthLayout>
  );
}
