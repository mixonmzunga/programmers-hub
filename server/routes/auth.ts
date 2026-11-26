import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  extractTokenFromRequest,
  getUserWithRoles,
  hashPassword,
  requireAuth,
  sanitizeExternalUrl,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  writeAuditLog,
} from '../auth';

export const authRouter = Router();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hydrateProfile(userId: string) {
  const profile = db
    .prepare(
      `SELECT id, full_name, username, email, avatar_url, cover_url, bio, country, city,
              experience_level, interests, skills, github_url, linkedin_url, portfolio_url, website_url,
              account_status, profile_completed, email_verified, last_active_at, created_at
       FROM profiles WHERE id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!profile) return null;
  const authInfo = getUserWithRoles(userId);
  const settings = db.prepare(`SELECT * FROM user_settings WHERE user_id = ?`).get(userId);
  const notifPrefs = db.prepare(`SELECT * FROM notification_preferences WHERE user_id = ?`).get(userId);

  return {
    ...profile,
    interests: JSON.parse((profile.interests as string) || '[]'),
    skills: JSON.parse((profile.skills as string) || '[]'),
    profile_completed: Boolean(profile.profile_completed),
    email_verified: Boolean(profile.email_verified),
    roles: authInfo?.roles || ['member'],
    settings: settings || {
      theme: 'light',
      show_online_status: 1,
      allow_direct_messages: 1,
      profile_visibility: 'public',
    },
    notification_preferences: notifPrefs || {},
  };
}

authRouter.get('/check-username', (req, res) => {
  const username = String(req.query.username || '').trim();
  if (!USERNAME_RE.test(username)) {
    res.json({ available: false, reason: 'Use 3–30 letters, numbers, or underscores.' });
    return;
  }
  const existing = db.prepare(`SELECT id FROM profiles WHERE username = ?`).get(username);
  res.json({ available: !existing });
});

authRouter.post('/signup', (req, res) => {
  const regSetting = db.prepare(`SELECT value FROM platform_settings WHERE key = 'registration_open'`).get() as
    | { value: string }
    | undefined;
  if (regSetting && JSON.parse(regSetting.value) === false) {
    res.status(403).json({ error: 'New registrations are temporarily paused by administration.' });
    return;
  }

  const {
    full_name,
    username,
    email,
    password,
    confirm_password,
    country = 'Malawi',
    interests = [],
    experience_level = 'Beginner',
    avatar_url = null,
  } = req.body || {};

  const cleanName = String(full_name || '').trim();
  const cleanUsername = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  const rawConfirm = String(confirm_password || '');

  if (cleanName.length < 2 || cleanName.length > 100) {
    res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    return;
  }
  if (!USERNAME_RE.test(cleanUsername)) {
    res.status(400).json({ error: 'Username must be 3–30 characters using letters, numbers, or underscores.' });
    return;
  }
  if (!EMAIL_RE.test(cleanEmail)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (rawPassword.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (rawPassword !== rawConfirm) {
    res.status(400).json({ error: 'Password confirmation does not match.' });
    return;
  }

  const validLevels = ['Beginner', 'Intermediate', 'Advanced', 'Professional'];
  const level = validLevels.includes(String(experience_level)) ? String(experience_level) : 'Beginner';

  const existingUsername = db.prepare(`SELECT id FROM profiles WHERE username = ?`).get(cleanUsername);
  if (existingUsername) {
    res.status(409).json({ error: 'That username is already taken.' });
    return;
  }

  const existingEmail = db.prepare(`SELECT id FROM profiles WHERE email = ?`).get(cleanEmail);
  if (existingEmail) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(rawPassword);
  const safeInterests = Array.isArray(interests) ? interests.slice(0, 20).map(String) : [];
  const safeAvatar =
    typeof avatar_url === 'string' && avatar_url.startsWith('/uploads/') ? avatar_url : sanitizeExternalUrl(avatar_url) || null;
  const verificationToken = crypto.randomBytes(24).toString('hex');

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO profiles (
        id, full_name, username, email, password_hash, avatar_url, country,
        experience_level, interests, skills, profile_completed, email_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(
      userId,
      cleanName,
      cleanUsername,
      cleanEmail,
      passwordHash,
      safeAvatar,
      String(country || 'Malawi').trim() || 'Malawi',
      level,
      JSON.stringify(safeInterests),
      JSON.stringify(safeInterests.slice(0, 8)),
      safeInterests.length > 0 ? 1 : 0
    );

    db.prepare(`INSERT INTO user_roles (id, user_id, role_id) VALUES (?, ?, 'role-member')`).run(
      crypto.randomUUID(),
      userId
    );
    db.prepare(`INSERT INTO user_settings (user_id, theme) VALUES (?, 'light')`).run(userId);
    db.prepare(`INSERT INTO notification_preferences (user_id) VALUES (?)`).run(userId);
    db.prepare(
      `INSERT INTO email_verifications (id, user_id, token, expires_at)
       VALUES (?, ?, ?, datetime('now', '+24 hours'))`
    ).run(crypto.randomUUID(), userId, verificationToken);

    // Auto-join Malawi Developers community if user selected Malawi, or keep open
    if (String(country).toLowerCase() === 'malawi') {
      db.prepare(
        `INSERT OR IGNORE INTO community_members (community_id, user_id, role, status)
         VALUES ('comm-malawi', ?, 'member', 'approved')`
      ).run(userId);
      db.prepare(
        `INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role)
         VALUES ('conv-comm-malawi', ?, 'member')`
      ).run(userId);
    }
  });

  tx();

  const token = signSessionToken(userId);
  setSessionCookie(req, res, token);
  writeAuditLog(userId, 'user.registered', 'profile', userId, { username: cleanUsername, country });

  res.status(201).json({
    token,
    user: hydrateProfile(userId),
    verificationToken: process.env.SMTP_HOST ? undefined : verificationToken,
  });
});

authRouter.post('/login', (req, res) => {
  const { identifier, password } = req.body || {};
  const cleanId = String(identifier || '').trim().toLowerCase();
  const rawPass = String(password || '');

  if (!cleanId || !rawPass) {
    res.status(400).json({ error: 'Email or username and password are required.' });
    return;
  }

  const row = db
    .prepare(`SELECT id, password_hash, account_status FROM profiles WHERE email = ? OR username = ?`)
    .get(cleanId, cleanId) as { id: string; password_hash: string; account_status: string } | undefined;

  if (!row || !verifyPassword(rawPass, row.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials. Please check your email/username and password.' });
    return;
  }

  if (row.account_status !== 'active') {
    res.status(403).json({ error: `This account has been ${row.account_status}. Contact support for assistance.` });
    return;
  }

  db.prepare(`UPDATE profiles SET last_active_at = datetime('now') WHERE id = ?`).run(row.id);
  const token = signSessionToken(row.id);
  setSessionCookie(req, res, token);

  res.json({
    token,
    user: hydrateProfile(row.id),
  });
});

authRouter.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ success: true });
});

authRouter.get('/me', (req, res) => {
  const token = extractTokenFromRequest(req);
  if (!token) {
    res.json({ user: null, token: null });
    return;
  }
  const userId = verifySessionToken(token);
  if (!userId) {
    clearSessionCookie(req, res);
    res.json({ user: null, token: null });
    return;
  }
  const profile = hydrateProfile(userId);
  if (!profile || (profile as { account_status?: string }).account_status !== 'active') {
    clearSessionCookie(req, res);
    res.json({ user: null, token: null });
    return;
  }
  res.json({ user: profile, token });
});

authRouter.post('/verify-email', (req, res) => {
  const token = String(req.body?.token || '').trim();
  if (!token) {
    res.status(400).json({ error: 'Verification token is required.' });
    return;
  }
  const record = db
    .prepare(
      `SELECT id, user_id, expires_at, used_at FROM email_verifications WHERE token = ?`
    )
    .get(token) as { id: string; user_id: string; expires_at: string; used_at: string | null } | undefined;

  if (!record || record.used_at) {
    res.status(400).json({ error: 'Verification link is invalid or has already been used.' });
    return;
  }

  const expired = db.prepare(`SELECT datetime('now') > ? as is_expired`).get(record.expires_at) as { is_expired: number };
  if (expired.is_expired) {
    res.status(400).json({ error: 'Verification token has expired. Request a new verification email.' });
    return;
  }

  db.transaction(() => {
    db.prepare(`UPDATE email_verifications SET used_at = datetime('now') WHERE id = ?`).run(record.id);
    db.prepare(`UPDATE profiles SET email_verified = 1 WHERE id = ?`).run(record.user_id);
  })();

  res.json({ success: true, user: hydrateProfile(record.user_id) });
});

authRouter.post('/resend-verification', requireAuth, (req: AuthenticatedRequest, res) => {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare(
    `INSERT INTO email_verifications (id, user_id, token, expires_at)
     VALUES (?, ?, ?, datetime('now', '+24 hours'))`
  ).run(crypto.randomUUID(), req.user!.id, token);

  res.json({
    success: true,
    verificationToken: process.env.SMTP_HOST ? undefined : token,
  });
});

authRouter.post('/forgot-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const user = db.prepare(`SELECT id FROM profiles WHERE email = ?`).get(email) as { id: string } | undefined;
  let resetToken: string | undefined;
  if (user) {
    resetToken = crypto.randomBytes(24).toString('hex');
    db.prepare(
      `INSERT INTO password_resets (id, user_id, token, expires_at)
       VALUES (?, ?, ?, datetime('now', '+2 hours'))`
    ).run(crypto.randomUUID(), user.id, resetToken);
  }
  res.json({
    success: true,
    message: 'If an account matches that email, password recovery instructions have been generated.',
    resetToken: process.env.SMTP_HOST ? undefined : resetToken,
  });
});

authRouter.post('/reset-password', (req, res) => {
  const { token, password, confirm_password } = req.body || {};
  const cleanToken = String(token || '').trim();
  const rawPass = String(password || '');
  if (!cleanToken || rawPass.length < 8 || rawPass !== String(confirm_password || '')) {
    res.status(400).json({ error: 'Valid reset token and matching 8+ character password are required.' });
    return;
  }
  const record = db
    .prepare(`SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token = ?`)
    .get(cleanToken) as { id: string; user_id: string; expires_at: string; used_at: string | null } | undefined;

  if (!record || record.used_at) {
    res.status(400).json({ error: 'Password reset token is invalid or already used.' });
    return;
  }
  const expired = db.prepare(`SELECT datetime('now') > ? as is_expired`).get(record.expires_at) as { is_expired: number };
  if (expired.is_expired) {
    res.status(400).json({ error: 'Password reset token has expired.' });
    return;
  }

  db.transaction(() => {
    db.prepare(`UPDATE password_resets SET used_at = datetime('now') WHERE id = ?`).run(record.id);
    db.prepare(`UPDATE profiles SET password_hash = ? WHERE id = ?`).run(hashPassword(rawPass), record.user_id);
  })();

  res.json({ success: true });
});

authRouter.post('/profile-setup', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    bio = '',
    city = '',
    country,
    experience_level,
    interests = [],
    skills = [],
    github_url = '',
    linkedin_url = '',
    portfolio_url = '',
    website_url = '',
    avatar_url,
  } = req.body || {};

  const safeInterests = Array.isArray(interests) ? interests.slice(0, 20).map(String) : [];
  const safeSkills = Array.isArray(skills) ? skills.slice(0, 20).map(String) : [];

  db.prepare(
    `UPDATE profiles SET
      bio = ?,
      city = ?,
      country = COALESCE(NULLIF(?, ''), country),
      experience_level = COALESCE(NULLIF(?, ''), experience_level),
      interests = ?,
      skills = ?,
      github_url = ?,
      linkedin_url = ?,
      portfolio_url = ?,
      website_url = ?,
      avatar_url = COALESCE(?, avatar_url),
      profile_completed = 1,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(bio).slice(0, 600),
    String(city).slice(0, 80),
    country ? String(country).slice(0, 80) : '',
    ['Beginner', 'Intermediate', 'Advanced', 'Professional'].includes(String(experience_level))
      ? String(experience_level)
      : '',
    JSON.stringify(safeInterests),
    JSON.stringify(safeSkills),
    sanitizeExternalUrl(github_url),
    sanitizeExternalUrl(linkedin_url),
    sanitizeExternalUrl(portfolio_url),
    sanitizeExternalUrl(website_url),
    typeof avatar_url === 'string' && avatar_url.startsWith('/uploads/') ? avatar_url : null,
    req.user!.id
  );

  res.json({ user: hydrateProfile(req.user!.id) });
});

authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { current_password, new_password, confirm_password } = req.body || {};
  const row = db.prepare(`SELECT password_hash FROM profiles WHERE id = ?`).get(req.user!.id) as { password_hash: string };
  if (!verifyPassword(String(current_password || ''), row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  const nextPass = String(new_password || '');
  if (nextPass.length < 8 || nextPass !== String(confirm_password || '')) {
    res.status(400).json({ error: 'New password must be at least 8 characters and match confirmation.' });
    return;
  }
  db.prepare(`UPDATE profiles SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(nextPass),
    req.user!.id
  );
  res.json({ success: true });
});

authRouter.delete('/delete-account', requireAuth, (req: AuthenticatedRequest, res) => {
  const password = String(req.body?.password || '');
  const row = db.prepare(`SELECT password_hash FROM profiles WHERE id = ?`).get(req.user!.id) as { password_hash: string };
  if (!verifyPassword(password, row.password_hash)) {
    res.status(400).json({ error: 'Password verification failed.' });
    return;
  }
  writeAuditLog(req.user!.id, 'user.deleted_self', 'profile', req.user!.id);
  db.prepare(`DELETE FROM profiles WHERE id = ?`).run(req.user!.id);
  clearSessionCookie(req, res);
  res.json({ success: true });
});
