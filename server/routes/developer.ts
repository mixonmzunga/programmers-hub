import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db';
import { AuthenticatedRequest, optionalAuth, requireAuth, sanitizeExternalUrl, writeAuditLog } from '../auth';
import { createAndEmitNotification } from '../ws';

export const developerRouter = Router();

// ============================================================================
// PROJECTS SHOWCASE
// ============================================================================
developerRouter.get('/projects', optionalAuth, (req: AuthenticatedRequest, res) => {
  const sort = String(req.query.sort || 'latest');
  const category = String(req.query.category || 'All');
  const tech = String(req.query.tech || '').trim();
  const q = String(req.query.q || '').trim();
  const ownerId = String(req.query.ownerId || '');
  const currentUserId = req.user?.id || '';

  const where = ["p.account_status = 'active'"];
  const params: unknown[] = [];

  if (category && category !== 'All') {
    where.push('pr.category = ?');
    params.push(category);
  }
  if (tech) {
    where.push('pr.technologies LIKE ?');
    params.push(`%${tech}%`);
  }
  if (ownerId) {
    where.push('pr.owner_id = ?');
    params.push(ownerId);
  }
  if (sort === 'featured') {
    where.push('pr.is_featured = 1');
  }
  if (q) {
    where.push('(pr.title LIKE ? OR pr.description LIKE ? OR pr.technologies LIKE ? OR p.username LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  let orderBy = 'pr.created_at DESC';
  if (sort === 'popular' || sort === 'trending') {
    orderBy = '(likes_count * 2 + comments_count) DESC, pr.created_at DESC';
  } else if (sort === 'featured') {
    orderBy = 'pr.is_featured DESC, likes_count DESC, pr.created_at DESC';
  }

  const rows = db
    .prepare(
      `SELECT pr.*, p.username as owner_username, p.full_name as owner_name, p.avatar_url as owner_avatar, p.country as owner_country,
              (SELECT COUNT(*) FROM project_likes pl WHERE pl.project_id = pr.id) as likes_count,
              (SELECT COUNT(*) FROM project_comments pc WHERE pc.project_id = pr.id) as comments_count,
              EXISTS(SELECT 1 FROM project_likes pl2 WHERE pl2.project_id = pr.id AND pl2.user_id = ?) as liked_by_me,
              EXISTS(SELECT 1 FROM bookmarks b WHERE b.target_id = pr.id AND b.target_type = 'project' AND b.user_id = ?) as bookmarked_by_me
       FROM projects pr
       JOIN profiles p ON p.id = pr.owner_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT 50`
    )
    .all(currentUserId, currentUserId, ...params) as any[];

  const getImgs = db.prepare(`SELECT id, image_url, caption FROM project_images WHERE project_id = ? ORDER BY sort_order ASC`);
  const projects = rows.map((r) => ({
    ...r,
    technologies: JSON.parse(r.technologies || '[]'),
    is_featured: Boolean(r.is_featured),
    liked_by_me: Boolean(r.liked_by_me),
    bookmarked_by_me: Boolean(r.bookmarked_by_me),
    screenshots: getImgs.all(r.id),
  }));

  res.json({ projects });
});

developerRouter.post('/projects', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    title,
    description,
    thumbnail_url = '',
    screenshots = [],
    technologies = [],
    category = 'Web Application',
    github_url = '',
    live_demo_url = '',
    status = 'In Development',
  } = req.body || {};

  if (!String(title || '').trim() || !String(description || '').trim()) {
    res.status(400).json({ error: 'Project title and description are required.' });
    return;
  }

  const id = crypto.randomUUID();
  const safeTech = Array.isArray(technologies) ? technologies.slice(0, 15).map(String) : [];
  const validStatus = ['Planning', 'In Development', 'Completed', 'Maintenance'].includes(String(status))
    ? String(status)
    : 'In Development';
  const safeThumb =
    typeof thumbnail_url === 'string' && (thumbnail_url.startsWith('/uploads/') || thumbnail_url.startsWith('/src/'))
      ? thumbnail_url
      : sanitizeExternalUrl(thumbnail_url);

  db.transaction(() => {
    db.prepare(
      `INSERT INTO projects (id, owner_id, title, description, thumbnail_url, category, technologies, github_url, live_demo_url, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(title).trim().slice(0, 140),
      String(description).trim(),
      safeThumb,
      String(category),
      JSON.stringify(safeTech),
      sanitizeExternalUrl(github_url),
      sanitizeExternalUrl(live_demo_url),
      validStatus
    );

    if (Array.isArray(screenshots)) {
      const insImg = db.prepare(`INSERT INTO project_images (id, project_id, image_url, sort_order) VALUES (?, ?, ?, ?)`);
      screenshots.slice(0, 6).forEach((url, idx) => {
        if (typeof url === 'string' && (url.startsWith('/uploads/') || sanitizeExternalUrl(url))) {
          insImg.run(crypto.randomUUID(), id, url, idx);
        }
      });
    }
  })();

  res.status(201).json({ id, success: true });
});

developerRouter.patch('/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const proj = db.prepare(`SELECT owner_id FROM projects WHERE id = ?`).get(req.params.id) as { owner_id: string } | undefined;
  if (!proj) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const isMod = req.user!.roles.includes('super_admin') || req.user!.roles.includes('moderator');
  if (proj.owner_id !== req.user!.id && !isMod) {
    res.status(403).json({ error: 'Only the project owner can edit this project.' });
    return;
  }
  const { title, description, status, category, github_url, live_demo_url, technologies } = req.body || {};
  db.prepare(
    `UPDATE projects SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      status = COALESCE(?, status),
      category = COALESCE(?, category),
      github_url = COALESCE(?, github_url),
      live_demo_url = COALESCE(?, live_demo_url),
      technologies = COALESCE(?, technologies),
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    title !== undefined ? String(title).slice(0, 140) : null,
    description !== undefined ? String(description) : null,
    ['Planning', 'In Development', 'Completed', 'Maintenance'].includes(String(status)) ? String(status) : null,
    category !== undefined ? String(category) : null,
    github_url !== undefined ? sanitizeExternalUrl(github_url) : null,
    live_demo_url !== undefined ? sanitizeExternalUrl(live_demo_url) : null,
    Array.isArray(technologies) ? JSON.stringify(technologies.slice(0, 15)) : null,
    req.params.id
  );
  res.json({ success: true });
});

developerRouter.delete('/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const proj = db.prepare(`SELECT owner_id FROM projects WHERE id = ?`).get(req.params.id) as { owner_id: string } | undefined;
  if (!proj) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const isMod = req.user!.roles.includes('super_admin') || req.user!.roles.includes('moderator');
  if (proj.owner_id !== req.user!.id && !isMod) {
    res.status(403).json({ error: 'Only the project owner can delete this project.' });
    return;
  }
  db.prepare(`DELETE FROM projects WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

developerRouter.post('/projects/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
  const proj = db.prepare(`SELECT id, owner_id, title FROM projects WHERE id = ?`).get(req.params.id) as
    | { id: string; owner_id: string; title: string }
    | undefined;
  if (!proj) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const existing = db.prepare(`SELECT 1 FROM project_likes WHERE project_id = ? AND user_id = ?`).get(proj.id, req.user!.id);
  let liked = false;
  if (existing) {
    db.prepare(`DELETE FROM project_likes WHERE project_id = ? AND user_id = ?`).run(proj.id, req.user!.id);
  } else {
    db.prepare(`INSERT INTO project_likes (project_id, user_id) VALUES (?, ?)`).run(proj.id, req.user!.id);
    liked = true;
    createAndEmitNotification({
      userId: proj.owner_id,
      actorId: req.user!.id,
      type: 'project_like',
      title: 'Project liked',
      message: `${req.user!.full_name} liked your project "${proj.title}"`,
      linkUrl: '/projects',
    });
  }
  const count = (db.prepare(`SELECT COUNT(*) as c FROM project_likes WHERE project_id = ?`).get(proj.id) as { c: number }).c;
  res.json({ liked, likes_count: count });
});

developerRouter.get('/projects/:id/comments', (req, res) => {
  const comments = db
    .prepare(
      `SELECT pc.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar
       FROM project_comments pc JOIN profiles p ON p.id = pc.author_id
       WHERE pc.project_id = ? ORDER BY pc.created_at ASC`
    )
    .all(req.params.id);
  res.json({ comments });
});

developerRouter.post('/projects/:id/comments', requireAuth, (req: AuthenticatedRequest, res) => {
  const proj = db.prepare(`SELECT id, owner_id, title FROM projects WHERE id = ?`).get(req.params.id) as
    | { id: string; owner_id: string; title: string }
    | undefined;
  if (!proj) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const content = String(req.body?.content || '').trim();
  if (!content) {
    res.status(400).json({ error: 'Comment cannot be empty.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO project_comments (id, project_id, author_id, content) VALUES (?, ?, ?, ?)`).run(
    id,
    proj.id,
    req.user!.id,
    content
  );
  createAndEmitNotification({
    userId: proj.owner_id,
    actorId: req.user!.id,
    type: 'project_comment',
    title: 'Project feedback',
    message: `${req.user!.full_name} commented on "${proj.title}"`,
    linkUrl: '/projects',
  });
  const comment = db
    .prepare(
      `SELECT pc.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar
       FROM project_comments pc JOIN profiles p ON p.id = pc.author_id WHERE pc.id = ?`
    )
    .get(id);
  res.status(201).json({ comment });
});

// ============================================================================
// PROGRAMMING COMMUNITIES
// ============================================================================
developerRouter.get('/communities', optionalAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id || '';
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || 'All');

  const where = ['1=1'];
  const params: unknown[] = [];
  if (q) {
    where.push('(c.name LIKE ? OR c.description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (category && category !== 'All') {
    where.push('c.category = ?');
    params.push(category);
  }

  const rows = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM community_members cm WHERE cm.community_id = c.id AND cm.status = 'approved') as members_count,
              (SELECT status FROM community_members cm2 WHERE cm2.community_id = c.id AND cm2.user_id = ?) as my_status,
              (SELECT role FROM community_members cm3 WHERE cm3.community_id = c.id AND cm3.user_id = ?) as my_role
       FROM communities c
       WHERE ${where.join(' AND ')}
       ORDER BY members_count DESC, c.name ASC`
    )
    .all(userId, userId, ...params)
    .map((c: any) => ({ ...c, rules: JSON.parse(c.rules || '[]') }));

  res.json({ communities: rows });
});

developerRouter.post('/communities', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, description, category = 'General', visibility = 'public', logo_url = '', cover_url = '', rules = [] } =
    req.body || {};
  const cleanName = String(name || '').trim();
  const cleanDesc = String(description || '').trim();
  if (cleanName.length < 3 || !cleanDesc) {
    res.status(400).json({ error: 'Community name and description are required.' });
    return;
  }
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const existing = db.prepare(`SELECT id FROM communities WHERE slug = ? OR name = ?`).get(slug, cleanName);
  if (existing) {
    res.status(409).json({ error: 'A community with this name already exists.' });
    return;
  }

  const id = crypto.randomUUID();
  const convId = `conv-${id}`;
  db.transaction(() => {
    db.prepare(
      `INSERT INTO communities (id, name, slug, description, logo_url, cover_url, category, visibility, rules, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      cleanName,
      slug,
      cleanDesc,
      typeof logo_url === 'string' && logo_url.startsWith('/uploads/') ? logo_url : '',
      typeof cover_url === 'string' && cover_url.startsWith('/uploads/') ? cover_url : '',
      String(category),
      visibility === 'private' ? 'private' : 'public',
      JSON.stringify(Array.isArray(rules) ? rules : []),
      req.user!.id
    );
    db.prepare(`INSERT INTO community_members (community_id, user_id, role, status) VALUES (?, ?, 'admin', 'approved')`).run(
      id,
      req.user!.id
    );
    db.prepare(`INSERT INTO conversations (id, is_group, name, description, community_id, created_by) VALUES (?, 1, ?, ?, ?, ?)`).run(
      convId,
      `${cleanName} Chat`,
      `Group chat for ${cleanName}`,
      id,
      req.user!.id
    );
    db.prepare(`INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, 'admin')`).run(
      convId,
      req.user!.id
    );
  })();

  res.status(201).json({ id, slug, success: true });
});

developerRouter.get('/communities/:slug', optionalAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id || '';
  const comm = db.prepare(`SELECT * FROM communities WHERE slug = ?`).get(req.params.slug) as any;
  if (!comm) {
    res.status(404).json({ error: 'Community not found.' });
    return;
  }
  const membership = userId
    ? (db
        .prepare(`SELECT role, status FROM community_members WHERE community_id = ? AND user_id = ?`)
        .get(comm.id, userId) as { role: string; status: string } | undefined)
    : undefined;
  const isSiteAdmin = req.user?.roles.includes('super_admin') || req.user?.roles.includes('moderator');
  const canViewContent = comm.visibility === 'public' || membership?.status === 'approved' || isSiteAdmin;

  const membersCount = (
    db.prepare(`SELECT COUNT(*) as c FROM community_members WHERE community_id = ? AND status = 'approved'`).get(comm.id) as {
      c: number;
    }
  ).c;

  if (!canViewContent) {
    res.json({
      community: {
        ...comm,
        rules: JSON.parse(comm.rules || '[]'),
        members_count: membersCount,
        my_status: membership?.status || null,
        my_role: membership?.role || null,
        locked: true,
      },
      posts: [],
      members: [],
      announcements: [],
      resources: [],
    });
    return;
  }

  const posts = db
    .prepare(
      `SELECT cp.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar
       FROM community_posts cp JOIN profiles p ON p.id = cp.author_id
       WHERE cp.community_id = ? ORDER BY cp.created_at DESC LIMIT 40`
    )
    .all(comm.id);

  const members = db
    .prepare(
      `SELECT cm.role, cm.status, cm.joined_at, p.id, p.username, p.full_name, p.avatar_url, p.country, p.experience_level
       FROM community_members cm JOIN profiles p ON p.id = cm.user_id
       WHERE cm.community_id = ? ORDER BY cm.role ASC, cm.joined_at ASC`
    )
    .all(comm.id);

  const announcements = db
    .prepare(
      `SELECT ca.*, p.username as author_username, p.full_name as author_name
       FROM community_announcements ca JOIN profiles p ON p.id = ca.author_id
       WHERE ca.community_id = ? ORDER BY ca.created_at DESC`
    )
    .all(comm.id);

  const resources = db
    .prepare(
      `SELECT cr.*, p.username as author_username, p.full_name as author_name
       FROM community_resources cr JOIN profiles p ON p.id = cr.author_id
       WHERE cr.community_id = ? ORDER BY cr.created_at DESC`
    )
    .all(comm.id);

  const conv = db.prepare(`SELECT id FROM conversations WHERE community_id = ?`).get(comm.id) as { id: string } | undefined;

  res.json({
    community: {
      ...comm,
      rules: JSON.parse(comm.rules || '[]'),
      members_count: membersCount,
      my_status: membership?.status || null,
      my_role: membership?.role || null,
      conversation_id: conv?.id || null,
      locked: false,
    },
    posts,
    members,
    announcements,
    resources,
  });
});

developerRouter.post('/communities/:id/join', requireAuth, (req: AuthenticatedRequest, res) => {
  const comm = db.prepare(`SELECT id, name, visibility, created_by FROM communities WHERE id = ?`).get(req.params.id) as
    | { id: string; name: string; visibility: string; created_by: string | null }
    | undefined;
  if (!comm) {
    res.status(404).json({ error: 'Community not found.' });
    return;
  }
  const existing = db
    .prepare(`SELECT status FROM community_members WHERE community_id = ? AND user_id = ?`)
    .get(comm.id, req.user!.id) as { status: string } | undefined;

  if (existing) {
    db.transaction(() => {
      db.prepare(`DELETE FROM community_members WHERE community_id = ? AND user_id = ?`).run(comm.id, req.user!.id);
      db.prepare(
        `DELETE FROM conversation_members WHERE conversation_id IN (SELECT id FROM conversations WHERE community_id = ?) AND user_id = ?`
      ).run(comm.id, req.user!.id);
    })();
    res.json({ status: null });
    return;
  }

  const nextStatus = comm.visibility === 'private' ? 'pending' : 'approved';
  db.transaction(() => {
    db.prepare(`INSERT INTO community_members (community_id, user_id, role, status) VALUES (?, ?, 'member', ?)`).run(
      comm.id,
      req.user!.id,
      nextStatus
    );
    if (nextStatus === 'approved') {
      db.prepare(
        `INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role)
         SELECT id, ?, 'member' FROM conversations WHERE community_id = ?`
      ).run(req.user!.id, comm.id);
    }
  })();

  if (nextStatus === 'pending' && comm.created_by) {
    createAndEmitNotification({
      userId: comm.created_by,
      actorId: req.user!.id,
      type: 'community_request',
      title: 'Membership request',
      message: `${req.user!.full_name} requested to join ${comm.name}.`,
      linkUrl: '/communities',
    });
  }

  res.json({ status: nextStatus });
});

developerRouter.post('/communities/:id/members/:userId/approve', requireAuth, (req: AuthenticatedRequest, res) => {
  const myMembership = db
    .prepare(`SELECT role FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'approved'`)
    .get(req.params.id, req.user!.id) as { role: string } | undefined;
  const isSiteAdmin = req.user!.roles.includes('super_admin') || req.user!.roles.includes('moderator');
  if (myMembership?.role !== 'admin' && myMembership?.role !== 'moderator' && !isSiteAdmin) {
    res.status(403).json({ error: 'Community admin permission required.' });
    return;
  }
  db.transaction(() => {
    db.prepare(`UPDATE community_members SET status = 'approved' WHERE community_id = ? AND user_id = ?`).run(
      req.params.id,
      req.params.userId
    );
    db.prepare(
      `INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role)
       SELECT id, ?, 'member' FROM conversations WHERE community_id = ?`
    ).run(req.params.userId, req.params.id);
  })();
  res.json({ success: true });
});

developerRouter.post('/communities/:id/posts', requireAuth, (req: AuthenticatedRequest, res) => {
  const member = db
    .prepare(`SELECT status FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'approved'`)
    .get(req.params.id, req.user!.id);
  if (!member) {
    res.status(403).json({ error: 'Join this community before posting.' });
    return;
  }
  const { title = '', content, code_snippet = '' } = req.body || {};
  if (!String(content || '').trim()) {
    res.status(400).json({ error: 'Post content is required.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO community_posts (id, community_id, author_id, title, content, code_snippet) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id,
    req.params.id,
    req.user!.id,
    String(title).slice(0, 140),
    String(content).trim(),
    String(code_snippet || '')
  );
  res.status(201).json({ id, success: true });
});

developerRouter.post('/communities/:id/announcements', requireAuth, (req: AuthenticatedRequest, res) => {
  const myMembership = db
    .prepare(`SELECT role FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'approved'`)
    .get(req.params.id, req.user!.id) as { role: string } | undefined;
  const isSiteAdmin = req.user!.roles.includes('super_admin') || req.user!.roles.includes('moderator');
  if (myMembership?.role !== 'admin' && myMembership?.role !== 'moderator' && !isSiteAdmin) {
    res.status(403).json({ error: 'Community admin permission required.' });
    return;
  }
  const { title, content } = req.body || {};
  if (!String(title || '').trim() || !String(content || '').trim()) {
    res.status(400).json({ error: 'Title and content required.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO community_announcements (id, community_id, author_id, title, content) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    req.params.id,
    req.user!.id,
    String(title).trim(),
    String(content).trim()
  );
  res.status(201).json({ id, success: true });
});

developerRouter.post('/communities/:id/resources', requireAuth, (req: AuthenticatedRequest, res) => {
  const member = db
    .prepare(`SELECT status FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'approved'`)
    .get(req.params.id, req.user!.id);
  if (!member) {
    res.status(403).json({ error: 'Community membership required.' });
    return;
  }
  const { title, url, description = '' } = req.body || {};
  const safeUrl = sanitizeExternalUrl(url);
  if (!String(title || '').trim() || !safeUrl) {
    res.status(400).json({ error: 'Valid title and HTTP/HTTPS URL required.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO community_resources (id, community_id, author_id, title, url, description) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id,
    req.params.id,
    req.user!.id,
    String(title).trim(),
    safeUrl,
    String(description)
  );
  res.status(201).json({ id, success: true });
});

// ============================================================================
// QUESTIONS & ANSWERS
// ============================================================================
developerRouter.get('/questions', optionalAuth, (req: AuthenticatedRequest, res) => {
  const filter = String(req.query.filter || 'latest');
  const tag = String(req.query.tag || '').trim();
  const q = String(req.query.q || '').trim();

  const where = ['1=1'];
  const params: unknown[] = [];
  if (tag) {
    where.push('qu.tags LIKE ?');
    params.push(`%${tag}%`);
  }
  if (q) {
    where.push('(qu.title LIKE ? OR qu.body LIKE ? OR qu.tags LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (filter === 'unanswered') {
    where.push('(SELECT COUNT(*) FROM answers a WHERE a.question_id = qu.id) = 0');
  }

  let orderBy = 'qu.created_at DESC';
  if (filter === 'most_answered' || filter === 'trending') {
    orderBy = 'answers_count DESC, qu.views_count DESC, qu.created_at DESC';
  }

  const rows = db
    .prepare(
      `SELECT qu.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar,
              (SELECT COUNT(*) FROM answers a WHERE a.question_id = qu.id) as answers_count
       FROM questions qu
       JOIN profiles p ON p.id = qu.author_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT 50`
    )
    .all(...params)
    .map((r: any) => ({ ...r, tags: JSON.parse(r.tags || '[]') }));

  res.json({ questions: rows });
});

developerRouter.get('/questions/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const q = db
    .prepare(
      `SELECT qu.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar
       FROM questions qu JOIN profiles p ON p.id = qu.author_id WHERE qu.id = ?`
    )
    .get(req.params.id) as any;
  if (!q) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  db.prepare(`UPDATE questions SET views_count = views_count + 1 WHERE id = ?`).run(q.id);
  const currentUserId = req.user?.id || '';
  const answers = db
    .prepare(
      `SELECT a.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar,
              COALESCE((SELECT SUM(vote) FROM answer_votes av WHERE av.answer_id = a.id), 0) as score,
              COALESCE((SELECT vote FROM answer_votes av2 WHERE av2.answer_id = a.id AND av2.user_id = ?), 0) as my_vote
       FROM answers a JOIN profiles p ON p.id = a.author_id
       WHERE a.question_id = ?
       ORDER BY (a.id = ?) DESC, score DESC, a.created_at ASC`
    )
    .all(currentUserId, q.id, q.accepted_answer_id || '') as any[];

  const getComments = db.prepare(
    `SELECT ac.*, p.username as author_username, p.full_name as author_name
     FROM answer_comments ac JOIN profiles p ON p.id = ac.author_id WHERE ac.answer_id = ? ORDER BY ac.created_at ASC`
  );

  res.json({
    question: { ...q, tags: JSON.parse(q.tags || '[]') },
    answers: answers.map((a) => ({
      ...a,
      is_helpful: Boolean(a.is_helpful),
      comments: getComments.all(a.id),
    })),
  });
});

developerRouter.post('/questions', requireAuth, (req: AuthenticatedRequest, res) => {
  const { title, body, code_snippet = '', code_language = 'typescript', screenshot_url = '', tags = [] } = req.body || {};
  if (!String(title || '').trim() || !String(body || '').trim()) {
    res.status(400).json({ error: 'Question title and details are required.' });
    return;
  }
  const id = crypto.randomUUID();
  const safeTags = Array.isArray(tags) ? tags.slice(0, 8).map(String) : [];
  db.prepare(
    `INSERT INTO questions (id, author_id, title, body, code_snippet, code_language, screenshot_url, tags)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    String(title).trim().slice(0, 180),
    String(body).trim(),
    String(code_snippet || ''),
    String(code_language || 'typescript'),
    typeof screenshot_url === 'string' && screenshot_url.startsWith('/uploads/') ? screenshot_url : '',
    JSON.stringify(safeTags)
  );
  res.status(201).json({ id, success: true });
});

developerRouter.post('/questions/:id/answers', requireAuth, (req: AuthenticatedRequest, res) => {
  const q = db.prepare(`SELECT id, author_id, title FROM questions WHERE id = ?`).get(req.params.id) as
    | { id: string; author_id: string; title: string }
    | undefined;
  if (!q) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  const { body, code_snippet = '' } = req.body || {};
  if (!String(body || '').trim()) {
    res.status(400).json({ error: 'Answer text cannot be empty.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO answers (id, question_id, author_id, body, code_snippet) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    q.id,
    req.user!.id,
    String(body).trim(),
    String(code_snippet || '')
  );
  createAndEmitNotification({
    userId: q.author_id,
    actorId: req.user!.id,
    type: 'question_answer',
    title: 'New answer',
    message: `${req.user!.full_name} answered your question "${q.title.slice(0, 50)}"`,
    linkUrl: '/questions',
  });
  res.status(201).json({ id, success: true });
});

developerRouter.post('/answers/:id/vote', requireAuth, (req: AuthenticatedRequest, res) => {
  const vote = Number(req.body?.vote);
  if (vote !== 1 && vote !== -1) {
    res.status(400).json({ error: 'Vote must be 1 or -1.' });
    return;
  }
  const existing = db
    .prepare(`SELECT vote FROM answer_votes WHERE answer_id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as { vote: number } | undefined;
  if (existing && existing.vote === vote) {
    db.prepare(`DELETE FROM answer_votes WHERE answer_id = ? AND user_id = ?`).run(req.params.id, req.user!.id);
  } else {
    db.prepare(
      `INSERT INTO answer_votes (answer_id, user_id, vote) VALUES (?, ?, ?)
       ON CONFLICT(answer_id, user_id) DO UPDATE SET vote = excluded.vote`
    ).run(req.params.id, req.user!.id, vote);
  }
  const score = (
    db.prepare(`SELECT COALESCE(SUM(vote), 0) as s FROM answer_votes WHERE answer_id = ?`).get(req.params.id) as { s: number }
  ).s;
  res.json({ score });
});

developerRouter.post('/questions/:id/accept/:answerId', requireAuth, (req: AuthenticatedRequest, res) => {
  const q = db.prepare(`SELECT author_id FROM questions WHERE id = ?`).get(req.params.id) as { author_id: string } | undefined;
  if (!q || q.author_id !== req.user!.id) {
    res.status(403).json({ error: 'Only the question author can accept an answer.' });
    return;
  }
  db.prepare(`UPDATE questions SET accepted_answer_id = ? WHERE id = ?`).run(req.params.answerId, req.params.id);
  res.json({ success: true });
});

developerRouter.post('/answers/:id/helpful', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE answers SET is_helpful = CASE WHEN is_helpful = 1 THEN 0 ELSE 1 END WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

developerRouter.post('/answers/:id/comments', requireAuth, (req: AuthenticatedRequest, res) => {
  const content = String(req.body?.content || '').trim();
  if (!content) {
    res.status(400).json({ error: 'Comment required.' });
    return;
  }
  db.prepare(`INSERT INTO answer_comments (id, answer_id, author_id, content) VALUES (?, ?, ?, ?)`).run(
    crypto.randomUUID(),
    req.params.id,
    req.user!.id,
    content
  );
  res.status(201).json({ success: true });
});

// ============================================================================
// OPPORTUNITIES & LEARNING RESOURCES
// ============================================================================
developerRouter.get('/opportunities', optionalAuth, (req: AuthenticatedRequest, res) => {
  const type = String(req.query.type || 'All');
  const q = String(req.query.q || '').trim();
  const userId = req.user?.id || '';

  const where = ['o.is_active = 1'];
  const params: unknown[] = [];
  if (type && type !== 'All') {
    where.push('o.opportunity_type = ?');
    params.push(type);
  }
  if (q) {
    where.push('(o.title LIKE ? OR o.organization LIKE ? OR o.description LIKE ? OR o.required_skills LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT o.*, p.username as publisher_username, p.full_name as publisher_name,
              EXISTS(SELECT 1 FROM bookmarks b WHERE b.user_id = ? AND b.target_type = 'opportunity' AND b.target_id = o.id) as bookmarked_by_me,
              EXISTS(SELECT 1 FROM opportunity_applications oa WHERE oa.opportunity_id = o.id AND oa.applicant_id = ?) as applied_by_me
       FROM opportunities o
       JOIN profiles p ON p.id = o.publisher_id
       WHERE ${where.join(' AND ')}
       ORDER BY o.created_at DESC
       LIMIT 50`
    )
    .all(userId, userId, ...params)
    .map((r: any) => ({
      ...r,
      required_skills: JSON.parse(r.required_skills || '[]'),
      bookmarked_by_me: Boolean(r.bookmarked_by_me),
      applied_by_me: Boolean(r.applied_by_me),
    }));

  res.json({ opportunities: rows });
});

developerRouter.post('/opportunities', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    title,
    organization,
    description,
    opportunity_type = 'Full-time',
    required_skills = [],
    location = 'Remote',
    work_mode = 'Remote',
    application_url,
    deadline = '',
  } = req.body || {};

  if (!String(title || '').trim() || !String(organization || '').trim() || !String(description || '').trim()) {
    res.status(400).json({ error: 'Title, organization, and description are required.' });
    return;
  }
  const safeUrl = sanitizeExternalUrl(application_url);
  if (!safeUrl && !String(application_url || '').includes('@')) {
    res.status(400).json({ error: 'Provide a valid application URL (https://...) or contact email.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO opportunities (id, publisher_id, title, organization, description, opportunity_type, required_skills, location, work_mode, application_url, deadline)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    String(title).trim(),
    String(organization).trim(),
    String(description).trim(),
    String(opportunity_type),
    JSON.stringify(Array.isArray(required_skills) ? required_skills : []),
    String(location || 'Remote'),
    ['Remote', 'Onsite', 'Hybrid'].includes(String(work_mode)) ? String(work_mode) : 'Remote',
    safeUrl || String(application_url).trim(),
    String(deadline || '')
  );
  res.status(201).json({ id, success: true });
});

developerRouter.post('/opportunities/:id/apply', requireAuth, (req: AuthenticatedRequest, res) => {
  const opp = db.prepare(`SELECT id, publisher_id, title FROM opportunities WHERE id = ?`).get(req.params.id) as
    | { id: string; publisher_id: string; title: string }
    | undefined;
  if (!opp) {
    res.status(404).json({ error: 'Opportunity not found.' });
    return;
  }
  db.prepare(`INSERT OR IGNORE INTO opportunity_applications (id, opportunity_id, applicant_id, note) VALUES (?, ?, ?, ?)`).run(
    crypto.randomUUID(),
    opp.id,
    req.user!.id,
    String(req.body?.note || '').slice(0, 500)
  );
  createAndEmitNotification({
    userId: opp.publisher_id,
    actorId: req.user!.id,
    type: 'opportunity_application',
    title: 'New applicant',
    message: `${req.user!.full_name} expressed interest in "${opp.title}"`,
    linkUrl: '/opportunities',
  });
  res.json({ success: true });
});

developerRouter.get('/resources', optionalAuth, (req: AuthenticatedRequest, res) => {
  const category = String(req.query.category || 'All');
  const type = String(req.query.type || 'All');
  const q = String(req.query.q || '').trim();
  const userId = req.user?.id || '';

  const where = ["r.status = 'approved'"];
  const params: unknown[] = [];
  if (category && category !== 'All') {
    where.push('r.category_name = ?');
    params.push(category);
  }
  if (type && type !== 'All') {
    where.push('r.resource_type = ?');
    params.push(type);
  }
  if (q) {
    where.push('(r.title LIKE ? OR r.description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const rows = db
    .prepare(
      `SELECT r.*, p.username as submitter_username, p.full_name as submitter_name,
              EXISTS(SELECT 1 FROM bookmarks b WHERE b.user_id = ? AND b.target_type = 'resource' AND b.target_id = r.id) as bookmarked_by_me
       FROM resources r
       JOIN profiles p ON p.id = r.submitted_by
       WHERE ${where.join(' AND ')}
       ORDER BY r.created_at DESC
       LIMIT 60`
    )
    .all(userId, ...params)
    .map((r: any) => ({ ...r, bookmarked_by_me: Boolean(r.bookmarked_by_me) }));

  res.json({ resources: rows });
});

developerRouter.post('/resources', requireAuth, (req: AuthenticatedRequest, res) => {
  const { category_name = 'Web Development', resource_type = 'Tutorial', title, description, url = '', code_snippet = '' } =
    req.body || {};
  if (!String(title || '').trim() || !String(description || '').trim()) {
    res.status(400).json({ error: 'Resource title and description are required.' });
    return;
  }
  const modSetting = db.prepare(`SELECT value FROM platform_settings WHERE key = 'require_resource_moderation'`).get() as
    | { value: string }
    | undefined;
  const status = modSetting && JSON.parse(modSetting.value) === true ? 'pending' : 'approved';
  const safeUrl =
    typeof url === 'string' && url.startsWith('/uploads/') ? url : sanitizeExternalUrl(url);

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO resources (id, submitted_by, category_name, resource_type, title, description, url, code_snippet, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    String(category_name),
    String(resource_type),
    String(title).trim(),
    String(description).trim(),
    safeUrl,
    String(code_snippet || ''),
    status
  );
  res.status(201).json({ id, status, success: true });
});

// ============================================================================
// GLOBAL SEARCH & USER REPORTS
// ============================================================================
developerRouter.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ developers: [], posts: [], projects: [], communities: [], questions: [], resources: [], opportunities: [] });
    return;
  }
  const like = `%${q}%`;
  const developers = db
    .prepare(
      `SELECT id, full_name, username, avatar_url, country, experience_level, skills
       FROM profiles WHERE account_status = 'active' AND (full_name LIKE ? OR username LIKE ? OR skills LIKE ?) LIMIT 10`
    )
    .all(like, like, like)
    .map((d: any) => ({ ...d, skills: JSON.parse(d.skills || '[]') }));

  const posts = db
    .prepare(
      `SELECT po.id, po.title, po.content, po.category, po.created_at, p.username as author_username, p.full_name as author_name
       FROM posts po JOIN profiles p ON p.id = po.author_id
       WHERE po.is_deleted = 0 AND (po.title LIKE ? OR po.content LIKE ? OR po.tags LIKE ?) LIMIT 10`
    )
    .all(like, like, like);

  const projects = db
    .prepare(
      `SELECT pr.id, pr.title, pr.description, pr.category, pr.status, p.username as owner_username
       FROM projects pr JOIN profiles p ON p.id = pr.owner_id
       WHERE pr.title LIKE ? OR pr.description LIKE ? OR pr.technologies LIKE ? LIMIT 10`
    )
    .all(like, like, like);

  const communities = db
    .prepare(
      `SELECT id, name, slug, description, category FROM communities
       WHERE visibility = 'public' AND (name LIKE ? OR description LIKE ?) LIMIT 10`
    )
    .all(like, like);

  const questions = db
    .prepare(`SELECT id, title, body, tags, created_at FROM questions WHERE title LIKE ? OR body LIKE ? LIMIT 10`)
    .all(like, like);

  const resources = db
    .prepare(`SELECT id, title, description, category_name, resource_type, url FROM resources WHERE status = 'approved' AND (title LIKE ? OR description LIKE ?) LIMIT 10`)
    .all(like, like);

  const opportunities = db
    .prepare(`SELECT id, title, organization, opportunity_type, location, work_mode FROM opportunities WHERE is_active = 1 AND (title LIKE ? OR organization LIKE ? OR description LIKE ?) LIMIT 10`)
    .all(like, like, like);

  res.json({ developers, posts, projects, communities, questions, resources, opportunities });
});

developerRouter.post('/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const { target_type, target_id, reason, details = '' } = req.body || {};
  if (!target_type || !target_id || !String(reason || '').trim()) {
    res.status(400).json({ error: 'Report target and reason are required.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id,
    req.user!.id,
    String(target_type),
    String(target_id),
    String(reason).trim(),
    String(details || '').slice(0, 1000)
  );
  writeAuditLog(req.user!.id, 'report.submitted', String(target_type), String(target_id), { reason });
  res.status(201).json({ id, success: true });
});
