import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db';
import {
  AuthenticatedRequest,
  hashPassword,
  requireAuth,
  requireModeratorOrAdmin,
  requireSuperAdmin,
  verifyPassword,
  writeAuditLog,
} from '../auth';
import { broadcastAll, createAndEmitNotification } from '../ws';

export const adminRouter = Router();

// Public/auth check for admin bootstrap & role status
adminRouter.get('/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const superAdminCount = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         WHERE r.name = 'super_admin'`
      )
      .get() as { c: number }
  ).c;

  const claimedHashRow = db
    .prepare(`SELECT value FROM platform_settings WHERE key = 'admin_passcode_hash'`)
    .get() as { value: string } | undefined;

  res.json({
    roles: req.user!.roles,
    isSuperAdmin: req.user!.roles.includes('super_admin'),
    isModerator: req.user!.roles.includes('moderator'),
    hasEnvPasscode: Boolean(process.env.ADMIN_PASSCODE),
    hasClaimedAdmin: superAdminCount > 0 || Boolean(claimedHashRow),
  });
});

// First-run atomic admin claim OR ADMIN_PASSCODE verification
adminRouter.post('/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  const passcode = String(req.body?.passcode || '').trim();
  if (passcode.length < 8) {
    res.status(400).json({ error: 'Admin passcode must be at least 8 characters.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE;
  const superAdminCount = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         WHERE r.name = 'super_admin'`
      )
      .get() as { c: number }
  ).c;

  const claimedHashRow = db
    .prepare(`SELECT value FROM platform_settings WHERE key = 'admin_passcode_hash'`)
    .get() as { value: string } | undefined;

  if (envPasscode) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid administrator passcode.' });
      return;
    }
  } else if (superAdminCount > 0 || claimedHashRow) {
    // Already claimed — verify against claimed hash if present
    if (!claimedHashRow || !verifyPassword(passcode, JSON.parse(claimedHashRow.value))) {
      res.status(403).json({ error: 'Administrator access is already claimed. Enter the valid admin passcode.' });
      return;
    }
  } else {
    // First-run atomic bootstrap: hash and lock passcode
    const hashed = hashPassword(passcode);
    db.prepare(
      `INSERT INTO platform_settings (key, value, updated_by) VALUES ('admin_passcode_hash', ?, ?)`
    ).run(JSON.stringify(hashed), req.user!.id);
  }

  db.prepare(`INSERT OR IGNORE INTO user_roles (id, user_id, role_id, assigned_by) VALUES (?, ?, 'role-super-admin', ?)`).run(
    crypto.randomUUID(),
    req.user!.id,
    req.user!.id
  );
  writeAuditLog(req.user!.id, 'admin.claimed', 'profile', req.user!.id);
  res.json({ success: true });
});

adminRouter.get('/overview', requireModeratorOrAdmin, (_req: AuthenticatedRequest, res) => {
  const stats = {
    totalUsers: (db.prepare(`SELECT COUNT(*) as c FROM profiles`).get() as { c: number }).c,
    activeUsers: (
      db.prepare(`SELECT COUNT(*) as c FROM profiles WHERE account_status = 'active' AND last_active_at >= datetime('now', '-7 days')`).get() as {
        c: number;
      }
    ).c,
    newRegistrations: (
      db.prepare(`SELECT COUNT(*) as c FROM profiles WHERE created_at >= datetime('now', '-7 days')`).get() as { c: number }
    ).c,
    totalPosts: (db.prepare(`SELECT COUNT(*) as c FROM posts WHERE is_deleted = 0`).get() as { c: number }).c,
    totalProjects: (db.prepare(`SELECT COUNT(*) as c FROM projects`).get() as { c: number }).c,
    totalCommunities: (db.prepare(`SELECT COUNT(*) as c FROM communities`).get() as { c: number }).c,
    totalQuestions: (db.prepare(`SELECT COUNT(*) as c FROM questions`).get() as { c: number }).c,
    reportedContent: (db.prepare(`SELECT COUNT(*) as c FROM reports`).get() as { c: number }).c,
    pendingModeration: (db.prepare(`SELECT COUNT(*) as c FROM reports WHERE status IN ('pending', 'investigating')`).get() as { c: number }).c,
  };

  const recentActivity = db
    .prepare(
      `SELECT al.*, p.username as actor_username, p.full_name as actor_name
       FROM audit_logs al LEFT JOIN profiles p ON p.id = al.actor_id
       ORDER BY al.created_at DESC LIMIT 20`
    )
    .all();

  const analyticsByCountry = db
    .prepare(`SELECT country, COUNT(*) as count FROM profiles GROUP BY country ORDER BY count DESC LIMIT 10`)
    .all();

  res.json({ stats, recentActivity, analyticsByCountry });
});

adminRouter.get('/users', requireModeratorOrAdmin, (req, res) => {
  const q = String(req.query.q || '').trim();
  const status = String(req.query.status || 'all');

  const where = ['1=1'];
  const params: unknown[] = [];
  if (q) {
    where.push('(p.full_name LIKE ? OR p.username LIKE ? OR p.email LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (status && status !== 'all') {
    where.push('p.account_status = ?');
    params.push(status);
  }

  const users = db
    .prepare(
      `SELECT p.id, p.full_name, p.username, p.email, p.country, p.experience_level, p.account_status,
              p.email_verified, p.created_at, p.last_active_at,
              (SELECT GROUP_CONCAT(r.name) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = p.id) as roles_csv
       FROM profiles p
       WHERE ${where.join(' AND ')}
       ORDER BY p.created_at DESC
       LIMIT 100`
    )
    .all(...params)
    .map((u: any) => ({
      ...u,
      roles: u.roles_csv ? String(u.roles_csv).split(',') : ['member'],
    }));

  res.json({ users });
});

adminRouter.patch('/users/:id/status', requireModeratorOrAdmin, (req: AuthenticatedRequest, res) => {
  const status = String(req.body?.status || '');
  const reason = String(req.body?.reason || 'Administrative review').trim();
  if (!['active', 'suspended', 'banned'].includes(status)) {
    res.status(400).json({ error: 'Invalid account status.' });
    return;
  }
  if (req.params.id === req.user!.id) {
    res.status(400).json({ error: 'You cannot change your own account status.' });
    return;
  }
  db.transaction(() => {
    db.prepare(`UPDATE profiles SET account_status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, req.params.id);
    db.prepare(
      `INSERT INTO moderation_actions (id, moderator_id, target_user_id, action_type, reason) VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), req.user!.id, req.params.id, `account_${status}`, reason);
    writeAuditLog(req.user!.id, `user.status_${status}`, 'profile', String(req.params.id), { reason });
  })();
  res.json({ success: true });
});

adminRouter.patch('/users/:id/role', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
  const roleName = String(req.body?.role || '');
  const roleRow = db.prepare(`SELECT id FROM roles WHERE name = ?`).get(roleName) as { id: string } | undefined;
  if (!roleRow) {
    res.status(400).json({ error: 'Invalid role.' });
    return;
  }
  if (req.params.id === req.user!.id && roleName !== 'super_admin') {
    res.status(400).json({ error: 'Cannot remove your own super_admin role.' });
    return;
  }
  db.transaction(() => {
    db.prepare(`DELETE FROM user_roles WHERE user_id = ?`).run(req.params.id);
    db.prepare(`INSERT INTO user_roles (id, user_id, role_id, assigned_by) VALUES (?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      req.params.id,
      roleRow.id,
      req.user!.id
    );
    writeAuditLog(req.user!.id, 'user.role_updated', 'profile', String(req.params.id), { role: roleName });
  })();
  res.json({ success: true });
});

adminRouter.get('/reports', requireModeratorOrAdmin, (_req, res) => {
  const reports = db
    .prepare(
      `SELECT r.*, p.username as reporter_username, p.full_name as reporter_name,
              rv.username as reviewer_username
       FROM reports r
       JOIN profiles p ON p.id = r.reporter_id
       LEFT JOIN profiles rv ON rv.id = r.reviewed_by
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 100`
    )
    .all();
  res.json({ reports });
});

adminRouter.patch('/reports/:id', requireModeratorOrAdmin, (req: AuthenticatedRequest, res) => {
  const { status, resolution_note = '', action_type = 'reviewed' } = req.body || {};
  if (!['pending', 'investigating', 'resolved', 'dismissed'].includes(String(status))) {
    res.status(400).json({ error: 'Invalid report status.' });
    return;
  }
  db.transaction(() => {
    db.prepare(
      `UPDATE reports SET status = ?, resolution_note = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(status, String(resolution_note), req.user!.id, req.params.id);
    db.prepare(
      `INSERT INTO moderation_actions (id, moderator_id, report_id, action_type, reason) VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), req.user!.id, req.params.id, String(action_type), String(resolution_note || status));
    writeAuditLog(req.user!.id, `report.${status}`, 'report', String(req.params.id), { resolution_note });
  })();
  res.json({ success: true });
});

adminRouter.get('/content', requireModeratorOrAdmin, (_req, res) => {
  const posts = db
    .prepare(
      `SELECT po.id, po.title, po.content, po.category, po.is_deleted, po.created_at, p.username as author_username
       FROM posts po JOIN profiles p ON p.id = po.author_id ORDER BY po.created_at DESC LIMIT 50`
    )
    .all();
  const comments = db
    .prepare(
      `SELECT c.id, c.content, c.is_deleted, c.created_at, p.username as author_username
       FROM comments c JOIN profiles p ON p.id = c.author_id ORDER BY c.created_at DESC LIMIT 50`
    )
    .all();
  const projects = db
    .prepare(
      `SELECT pr.id, pr.title, pr.category, pr.status, pr.is_featured, pr.created_at, p.username as owner_username
       FROM projects pr JOIN profiles p ON p.id = pr.owner_id ORDER BY pr.created_at DESC LIMIT 50`
    )
    .all();
  const communities = db
    .prepare(
      `SELECT c.id, c.name, c.slug, c.category, c.visibility, c.created_at,
              (SELECT COUNT(*) FROM community_members cm WHERE cm.community_id = c.id) as members_count
       FROM communities c ORDER BY c.created_at DESC LIMIT 50`
    )
    .all();
  const questions = db
    .prepare(
      `SELECT q.id, q.title, q.created_at, p.username as author_username
       FROM questions q JOIN profiles p ON p.id = q.author_id ORDER BY q.created_at DESC LIMIT 50`
    )
    .all();
  const opportunities = db
    .prepare(
      `SELECT o.id, o.title, o.organization, o.opportunity_type, o.is_active, o.created_at, p.username as publisher_username
       FROM opportunities o JOIN profiles p ON p.id = o.publisher_id ORDER BY o.created_at DESC LIMIT 50`
    )
    .all();
  const resources = db
    .prepare(
      `SELECT r.id, r.title, r.category_name, r.resource_type, r.status, r.created_at, p.username as submitter_username
       FROM resources r JOIN profiles p ON p.id = r.submitted_by ORDER BY r.created_at DESC LIMIT 50`
    )
    .all();

  res.json({ posts, comments, projects, communities, questions, opportunities, resources });
});

adminRouter.post('/projects/:id/feature', requireModeratorOrAdmin, (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE projects SET is_featured = CASE WHEN is_featured = 1 THEN 0 ELSE 1 END WHERE id = ?`).run(req.params.id);
  writeAuditLog(req.user!.id, 'project.toggle_feature', 'project', String(req.params.id));
  res.json({ success: true });
});

adminRouter.delete('/content/:type/:id', requireModeratorOrAdmin, (req: AuthenticatedRequest, res) => {
  const { type, id } = req.params;
  const cleanId = String(id);
  switch (type) {
    case 'post':
      db.prepare(`UPDATE posts SET is_deleted = 1 WHERE id = ?`).run(cleanId);
      break;
    case 'comment':
      db.prepare(`UPDATE comments SET is_deleted = 1 WHERE id = ?`).run(cleanId);
      break;
    case 'project':
      db.prepare(`DELETE FROM projects WHERE id = ?`).run(cleanId);
      break;
    case 'question':
      db.prepare(`DELETE FROM questions WHERE id = ?`).run(cleanId);
      break;
    case 'opportunity':
      db.prepare(`UPDATE opportunities SET is_active = 0 WHERE id = ?`).run(cleanId);
      break;
    case 'resource':
      db.prepare(`UPDATE resources SET status = 'rejected' WHERE id = ?`).run(cleanId);
      break;
    case 'community':
      db.prepare(`DELETE FROM communities WHERE id = ?`).run(cleanId);
      break;
    default:
      res.status(400).json({ error: 'Unknown content type.' });
      return;
  }
  writeAuditLog(req.user!.id, `content.removed_${type}`, String(type), cleanId);
  res.json({ success: true });
});

adminRouter.patch('/resources/:id/approve', requireModeratorOrAdmin, (req: AuthenticatedRequest, res) => {
  const status = req.body?.status === 'rejected' ? 'rejected' : 'approved';
  db.prepare(`UPDATE resources SET status = ? WHERE id = ?`).run(status, req.params.id);
  writeAuditLog(req.user!.id, `resource.${status}`, 'resource', String(req.params.id));
  res.json({ success: true });
});

adminRouter.get('/announcements', requireModeratorOrAdmin, (_req, res) => {
  const announcements = db
    .prepare(
      `SELECT a.*, p.username as author_username, p.full_name as author_name
       FROM announcements a JOIN profiles p ON p.id = a.author_id ORDER BY a.created_at DESC`
    )
    .all();
  res.json({ announcements });
});

adminRouter.post('/announcements', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
  const { title, body, priority = 'normal', notify_all = true } = req.body || {};
  if (!String(title || '').trim() || !String(body || '').trim()) {
    res.status(400).json({ error: 'Announcement title and body are required.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO announcements (id, author_id, title, body, priority) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    req.user!.id,
    String(title).trim(),
    String(body).trim(),
    ['normal', 'important', 'urgent'].includes(String(priority)) ? String(priority) : 'normal'
  );
  writeAuditLog(req.user!.id, 'announcement.published', 'announcement', id, { title });

  if (notify_all) {
    const users = db.prepare(`SELECT id FROM profiles WHERE account_status = 'active' AND id <> ?`).all(req.user!.id) as {
      id: string;
    }[];
    for (const u of users) {
      createAndEmitNotification({
        userId: u.id,
        actorId: req.user!.id,
        type: 'admin_announcement',
        title: String(title).trim(),
        message: String(body).trim().slice(0, 120),
        linkUrl: '/dashboard',
      });
    }
  }
  broadcastAll('announcement:new', { id, title, body, priority });
  res.status(201).json({ id, success: true });
});

adminRouter.delete('/announcements/:id', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
  db.prepare(`DELETE FROM announcements WHERE id = ?`).run(req.params.id);
  writeAuditLog(req.user!.id, 'announcement.deleted', 'announcement', String(req.params.id));
  res.json({ success: true });
});

adminRouter.get('/audit-logs', requireSuperAdmin, (_req, res) => {
  const logs = db
    .prepare(
      `SELECT al.*, p.username as actor_username, p.full_name as actor_name
       FROM audit_logs al LEFT JOIN profiles p ON p.id = al.actor_id
       ORDER BY al.created_at DESC LIMIT 120`
    )
    .all();
  res.json({ logs });
});

adminRouter.get('/settings', requireSuperAdmin, (_req, res) => {
  const rows = db
    .prepare(`SELECT key, value, updated_at FROM platform_settings WHERE key <> 'admin_passcode_hash'`)
    .all() as { key: string; value: string; updated_at: string }[];
  const settings: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      settings[r.key] = JSON.parse(r.value);
    } catch {
      settings[r.key] = r.value;
    }
  }
  res.json({ settings });
});

adminRouter.patch('/settings', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
  const allowedKeys = ['site_name', 'tagline', 'registration_open', 'require_resource_moderation'];
  const updates = req.body || {};
  const stmt = db.prepare(
    `INSERT INTO platform_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = datetime('now')`
  );
  for (const key of allowedKeys) {
    if (updates[key] !== undefined) {
      stmt.run(key, JSON.stringify(updates[key]), req.user!.id);
    }
  }
  writeAuditLog(req.user!.id, 'platform_settings.updated', 'platform_settings', 'global', updates);
  res.json({ success: true });
});
