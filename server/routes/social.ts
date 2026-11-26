import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router } from 'express';
import { db, UPLOADS_DIR } from '../db';
import {
  AuthenticatedRequest,
  optionalAuth,
  requireAuth,
  sanitizeExternalUrl,
  writeAuditLog,
} from '../auth';
import { broadcastAll, createAndEmitNotification, getOnlineUserIds } from '../ws';

export const socialRouter = Router();

const ALLOWED_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/zip': '.zip',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

socialRouter.post('/upload', requireAuth, upload.single('file'), (req: AuthenticatedRequest, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No file provided.' });
    return;
  }
  const ext = ALLOWED_MIMES[file.mimetype];
  if (!ext) {
    res.status(400).json({ error: 'Unsupported file type. Allowed: JPG, PNG, WebP, GIF, PDF, TXT, ZIP.' });
    return;
  }
  const filename = `${crypto.randomUUID()}${ext}`;
  const resolvedPath = path.resolve(UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload path.' });
    return;
  }
  fs.writeFileSync(resolvedPath, file.buffer);
  res.status(201).json({
    url: `/uploads/${filename}`,
    name: path.basename(file.originalname).slice(0, 120),
    type: file.mimetype,
    size: file.size,
  });
});

socialRouter.get('/public/overview', (_req, res) => {
  const stats = {
    developers: (db.prepare(`SELECT COUNT(*) as c FROM profiles WHERE account_status = 'active'`).get() as { c: number }).c,
    projects: (db.prepare(`SELECT COUNT(*) as c FROM projects`).get() as { c: number }).c,
    communities: (db.prepare(`SELECT COUNT(*) as c FROM communities`).get() as { c: number }).c,
    discussions:
      (db.prepare(`SELECT COUNT(*) as c FROM posts WHERE is_deleted = 0`).get() as { c: number }).c +
      (db.prepare(`SELECT COUNT(*) as c FROM questions`).get() as { c: number }).c,
  };

  const featuredDevelopers = db
    .prepare(
      `SELECT p.id, p.full_name, p.username, p.avatar_url, p.bio, p.country, p.city, p.experience_level, p.skills,
              (SELECT COUNT(*) FROM follows f WHERE f.following_id = p.id) as followers_count,
              (SELECT COUNT(*) FROM projects pr WHERE pr.owner_id = p.id) as projects_count
       FROM profiles p
       WHERE p.account_status = 'active'
       ORDER BY followers_count DESC, projects_count DESC, p.created_at DESC
       LIMIT 6`
    )
    .all()
    .map((d: any) => ({ ...d, skills: JSON.parse(d.skills || '[]') }));

  const featuredProjects = db
    .prepare(
      `SELECT pr.*, p.username as owner_username, p.full_name as owner_name, p.avatar_url as owner_avatar,
              (SELECT COUNT(*) FROM project_likes pl WHERE pl.project_id = pr.id) as likes_count,
              (SELECT COUNT(*) FROM project_comments pc WHERE pc.project_id = pr.id) as comments_count
       FROM projects pr
       JOIN profiles p ON p.id = pr.owner_id
       WHERE p.account_status = 'active'
       ORDER BY pr.is_featured DESC, likes_count DESC, pr.created_at DESC
       LIMIT 6`
    )
    .all()
    .map((pr: any) => ({ ...pr, technologies: JSON.parse(pr.technologies || '[]') }));

  const popularCommunities = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM community_members cm WHERE cm.community_id = c.id AND cm.status = 'approved') as members_count
       FROM communities c
       WHERE c.visibility = 'public'
       ORDER BY members_count DESC, c.name ASC
       LIMIT 6`
    )
    .all();

  const latestDiscussions = db
    .prepare(
      `SELECT po.id, po.title, po.content, po.category, po.post_type, po.created_at,
              p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar,
              (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = po.id) as likes_count,
              (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = po.id AND cm.is_deleted = 0) as comments_count
       FROM posts po
       JOIN profiles p ON p.id = po.author_id
       WHERE po.is_deleted = 0 AND p.account_status = 'active'
       ORDER BY po.created_at DESC
       LIMIT 5`
    )
    .all();

  const announcements = db
    .prepare(
      `SELECT a.*, p.full_name as author_name, p.username as author_username
       FROM announcements a
       JOIN profiles p ON p.id = a.author_id
       WHERE a.is_active = 1
       ORDER BY a.created_at DESC
       LIMIT 3`
    )
    .all();

  res.json({
    stats,
    featuredDevelopers,
    featuredProjects,
    popularCommunities,
    latestDiscussions,
    announcements,
  });
});

socialRouter.get('/dashboard/sidebar', optionalAuth, (req: AuthenticatedRequest, res) => {
  const onlineIds = getOnlineUserIds();
  const onlineMembers =
    onlineIds.length > 0
      ? db
          .prepare(
            `SELECT id, full_name, username, avatar_url, country, experience_level
             FROM profiles
             WHERE id IN (${onlineIds.map(() => '?').join(',')}) AND account_status = 'active'
             LIMIT 12`
          )
          .all(...onlineIds)
      : [];

  const popularCommunities = db
    .prepare(
      `SELECT c.id, c.name, c.slug, c.category,
              (SELECT COUNT(*) FROM community_members cm WHERE cm.community_id = c.id AND cm.status = 'approved') as members_count
       FROM communities c
       WHERE c.visibility = 'public'
       ORDER BY members_count DESC, c.name ASC
       LIMIT 5`
    )
    .all();

  const userId = req.user?.id || '';
  const suggestedDevelopers = db
    .prepare(
      `SELECT p.id, p.full_name, p.username, p.avatar_url, p.country, p.experience_level, p.skills,
              (SELECT COUNT(*) FROM follows f WHERE f.following_id = p.id) as followers_count,
              EXISTS(SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = p.id) as is_following
       FROM profiles p
       WHERE p.id <> ? AND p.account_status = 'active'
       ORDER BY followers_count DESC, p.created_at DESC
       LIMIT 5`
    )
    .all(userId, userId)
    .map((d: any) => ({ ...d, skills: JSON.parse(d.skills || '[]'), is_following: Boolean(d.is_following) }));

  // Aggregate real trending tags from recent posts & questions
  const tagCounts: Record<string, number> = {};
  const postTags = db.prepare(`SELECT tags FROM posts WHERE is_deleted = 0 ORDER BY created_at DESC LIMIT 100`).all() as { tags: string }[];
  for (const row of postTags) {
    try {
      for (const t of JSON.parse(row.tags || '[]')) {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      }
    } catch {}
  }
  const trendingTopics = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([tag, count]) => ({ tag, count }));

  const announcements = db
    .prepare(`SELECT id, title, body, priority, created_at FROM announcements WHERE is_active = 1 ORDER BY created_at DESC LIMIT 3`)
    .all();

  res.json({
    onlineMembers,
    popularCommunities,
    suggestedDevelopers,
    trendingTopics,
    announcements,
  });
});

// Posts
socialRouter.get('/posts', optionalAuth, (req: AuthenticatedRequest, res) => {
  const category = String(req.query.category || 'All Posts');
  const sort = String(req.query.sort || 'latest');
  const q = String(req.query.q || '').trim();
  const bookmarkedOnly = req.query.bookmarked === '1';
  const authorId = String(req.query.authorId || '');
  const limit = Math.min(Number(req.query.limit || 20), 50);
  const offset = Math.max(Number(req.query.offset || 0), 0);
  const currentUserId = req.user?.id || '';

  const where: string[] = ['po.is_deleted = 0', "p.account_status = 'active'"];
  const params: unknown[] = [];

  if (category && category !== 'All Posts') {
    where.push('po.category = ?');
    params.push(category);
  }
  if (authorId) {
    where.push('po.author_id = ?');
    params.push(authorId);
  }
  if (q) {
    where.push('(po.content LIKE ? OR po.title LIKE ? OR po.tags LIKE ? OR p.username LIKE ? OR p.full_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (sort === 'following' && currentUserId) {
    where.push('(po.author_id = ? OR EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = po.author_id))');
    params.push(currentUserId, currentUserId);
  }
  if (bookmarkedOnly && currentUserId) {
    where.push("EXISTS(SELECT 1 FROM bookmarks b WHERE b.user_id = ? AND b.target_type = 'post' AND b.target_id = po.id)");
    params.push(currentUserId);
  }

  const orderBy =
    sort === 'trending'
      ? '(likes_count * 2 + comments_count * 3) DESC, po.created_at DESC'
      : 'po.created_at DESC';

  const sql = `
    SELECT po.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar,
           p.experience_level as author_level, p.country as author_country,
           (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = po.id) as likes_count,
           (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = po.id AND cm.is_deleted = 0) as comments_count,
           EXISTS(SELECT 1 FROM post_likes pl2 WHERE pl2.post_id = po.id AND pl2.user_id = ?) as liked_by_me,
           EXISTS(SELECT 1 FROM bookmarks b2 WHERE b2.target_id = po.id AND b2.target_type = 'post' AND b2.user_id = ?) as bookmarked_by_me
    FROM posts po
    JOIN profiles p ON p.id = po.author_id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `;

  const rows = db.prepare(sql).all(currentUserId, currentUserId, ...params, limit, offset) as any[];
  const getMedia = db.prepare(`SELECT id, media_url, media_type FROM post_media WHERE post_id = ?`);

  const posts = rows.map((r) => ({
    ...r,
    tags: JSON.parse(r.tags || '[]'),
    liked_by_me: Boolean(r.liked_by_me),
    bookmarked_by_me: Boolean(r.bookmarked_by_me),
    media: getMedia.all(r.id),
  }));

  res.json({ posts });
});

socialRouter.post('/posts', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    post_type = 'text',
    category = 'General Programming',
    title = '',
    content,
    code_snippet = '',
    code_language = 'typescript',
    external_url = '',
    tags = [],
    media_urls = [],
  } = req.body || {};

  const cleanContent = String(content || '').trim();
  if (!cleanContent) {
    res.status(400).json({ error: 'Post content cannot be empty.' });
    return;
  }

  const id = crypto.randomUUID();
  const safeTags = Array.isArray(tags) ? tags.slice(0, 10).map((t) => String(t).trim()).filter(Boolean) : [];
  const safeUrl = sanitizeExternalUrl(external_url);

  db.transaction(() => {
    db.prepare(
      `INSERT INTO posts (id, author_id, post_type, category, title, content, code_snippet, code_language, external_url, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(post_type),
      String(category),
      String(title || '').slice(0, 160),
      cleanContent,
      String(code_snippet || ''),
      String(code_language || 'typescript'),
      safeUrl,
      JSON.stringify(safeTags)
    );

    if (Array.isArray(media_urls)) {
      const insertMedia = db.prepare(`INSERT INTO post_media (id, post_id, media_url, media_type) VALUES (?, ?, ?, 'image')`);
      for (const m of media_urls.slice(0, 4)) {
        if (typeof m === 'string' && (m.startsWith('/uploads/') || sanitizeExternalUrl(m))) {
          insertMedia.run(crypto.randomUUID(), id, m);
        }
      }
    }
  })();

  const created = db
    .prepare(
      `SELECT po.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar,
              p.experience_level as author_level, p.country as author_country
       FROM posts po JOIN profiles p ON p.id = po.author_id WHERE po.id = ?`
    )
    .get(id) as any;

  const fullPost = {
    ...created,
    tags: safeTags,
    likes_count: 0,
    comments_count: 0,
    liked_by_me: false,
    bookmarked_by_me: false,
    media: db.prepare(`SELECT id, media_url, media_type FROM post_media WHERE post_id = ?`).all(id),
  };

  broadcastAll('post:new', fullPost);
  res.status(201).json({ post: fullPost });
});

socialRouter.patch('/posts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const post = db.prepare(`SELECT author_id FROM posts WHERE id = ? AND is_deleted = 0`).get(req.params.id) as
    | { author_id: string }
    | undefined;
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const isMod = req.user!.roles.includes('super_admin') || req.user!.roles.includes('moderator');
  if (post.author_id !== req.user!.id && !isMod) {
    res.status(403).json({ error: 'You can only edit your own posts.' });
    return;
  }
  const { title, content, category, code_snippet, tags } = req.body || {};
  db.prepare(
    `UPDATE posts SET
      title = COALESCE(?, title),
      content = COALESCE(?, content),
      category = COALESCE(?, category),
      code_snippet = COALESCE(?, code_snippet),
      tags = COALESCE(?, tags),
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    title !== undefined ? String(title).slice(0, 160) : null,
    content !== undefined ? String(content) : null,
    category !== undefined ? String(category) : null,
    code_snippet !== undefined ? String(code_snippet) : null,
    Array.isArray(tags) ? JSON.stringify(tags.slice(0, 10)) : null,
    req.params.id
  );
  res.json({ success: true });
});

socialRouter.delete('/posts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const post = db.prepare(`SELECT author_id FROM posts WHERE id = ? AND is_deleted = 0`).get(req.params.id) as
    | { author_id: string }
    | undefined;
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const isMod = req.user!.roles.includes('super_admin') || req.user!.roles.includes('moderator');
  if (post.author_id !== req.user!.id && !isMod) {
    res.status(403).json({ error: 'You can only delete your own posts.' });
    return;
  }
  db.prepare(`UPDATE posts SET is_deleted = 1, updated_at = datetime('now') WHERE id = ?`).run(req.params.id);
  if (post.author_id !== req.user!.id) {
    writeAuditLog(req.user!.id, 'post.moderated_delete', 'post', String(req.params.id));
  }
  res.json({ success: true });
});

socialRouter.post('/posts/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
  const post = db.prepare(`SELECT id, author_id, title, content FROM posts WHERE id = ? AND is_deleted = 0`).get(req.params.id) as
    | { id: string; author_id: string; title: string; content: string }
    | undefined;
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const existing = db
    .prepare(`SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?`)
    .get(post.id, req.user!.id);

  let liked = false;
  if (existing) {
    db.prepare(`DELETE FROM post_likes WHERE post_id = ? AND user_id = ?`).run(post.id, req.user!.id);
  } else {
    db.prepare(`INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)`).run(post.id, req.user!.id);
    liked = true;
    createAndEmitNotification({
      userId: post.author_id,
      actorId: req.user!.id,
      type: 'post_like',
      title: 'Post liked',
      message: `${req.user!.full_name} liked your post "${(post.title || post.content).slice(0, 48)}"`,
      linkUrl: '/feed',
    });
  }
  const count = (db.prepare(`SELECT COUNT(*) as c FROM post_likes WHERE post_id = ?`).get(post.id) as { c: number }).c;
  res.json({ liked, likes_count: count });
});

socialRouter.post('/bookmarks', requireAuth, (req: AuthenticatedRequest, res) => {
  const { target_type, target_id } = req.body || {};
  if (!['post', 'project', 'resource', 'opportunity'].includes(String(target_type)) || !target_id) {
    res.status(400).json({ error: 'Invalid bookmark target.' });
    return;
  }
  const existing = db
    .prepare(`SELECT id FROM bookmarks WHERE user_id = ? AND target_type = ? AND target_id = ?`)
    .get(req.user!.id, target_type, target_id) as { id: string } | undefined;

  if (existing) {
    db.prepare(`DELETE FROM bookmarks WHERE id = ?`).run(existing.id);
    res.json({ bookmarked: false });
  } else {
    db.prepare(`INSERT INTO bookmarks (id, user_id, target_type, target_id) VALUES (?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      req.user!.id,
      target_type,
      target_id
    );
    res.json({ bookmarked: true });
  }
});

socialRouter.get('/posts/:id/comments', optionalAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id || '';
  const rows = db
    .prepare(
      `SELECT c.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar,
              (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) as likes_count,
              EXISTS(SELECT 1 FROM comment_likes cl2 WHERE cl2.comment_id = c.id AND cl2.user_id = ?) as liked_by_me
       FROM comments c
       JOIN profiles p ON p.id = c.author_id
       WHERE c.post_id = ? AND c.is_deleted = 0
       ORDER BY c.created_at ASC`
    )
    .all(userId, req.params.id)
    .map((r: any) => ({ ...r, liked_by_me: Boolean(r.liked_by_me) }));
  res.json({ comments: rows });
});

socialRouter.post('/posts/:id/comments', requireAuth, (req: AuthenticatedRequest, res) => {
  const post = db.prepare(`SELECT id, author_id FROM posts WHERE id = ? AND is_deleted = 0`).get(req.params.id) as
    | { id: string; author_id: string }
    | undefined;
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const content = String(req.body?.content || '').trim();
  const parentId = req.body?.parent_id ? String(req.body.parent_id) : null;
  if (!content) {
    res.status(400).json({ error: 'Comment cannot be empty.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO comments (id, post_id, author_id, parent_id, content) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    post.id,
    req.user!.id,
    parentId,
    content
  );

  if (parentId) {
    const parent = db.prepare(`SELECT author_id FROM comments WHERE id = ?`).get(parentId) as { author_id: string } | undefined;
    if (parent) {
      createAndEmitNotification({
        userId: parent.author_id,
        actorId: req.user!.id,
        type: 'comment_reply',
        title: 'New reply',
        message: `${req.user!.full_name} replied to your comment.`,
        linkUrl: '/feed',
      });
    }
  } else {
    createAndEmitNotification({
      userId: post.author_id,
      actorId: req.user!.id,
      type: 'post_comment',
      title: 'New comment',
      message: `${req.user!.full_name} commented on your post.`,
      linkUrl: '/feed',
    });
  }

  const comment = db
    .prepare(
      `SELECT c.*, p.username as author_username, p.full_name as author_name, p.avatar_url as author_avatar
       FROM comments c JOIN profiles p ON p.id = c.author_id WHERE c.id = ?`
    )
    .get(id);
  res.status(201).json({ comment: { ...(comment as object), likes_count: 0, liked_by_me: false } });
});

socialRouter.post('/comments/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
  const existing = db
    .prepare(`SELECT 1 FROM comment_likes WHERE comment_id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id);
  if (existing) {
    db.prepare(`DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?`).run(req.params.id, req.user!.id);
    res.json({ liked: false });
  } else {
    db.prepare(`INSERT INTO comment_likes (comment_id, user_id) VALUES (?, ?)`).run(req.params.id, req.user!.id);
    res.json({ liked: true });
  }
});

// Profiles & Follows
socialRouter.get('/profiles', optionalAuth, (req: AuthenticatedRequest, res) => {
  const q = String(req.query.q || '').trim();
  const country = String(req.query.country || '').trim();
  const skill = String(req.query.skill || '').trim();
  const currentUserId = req.user?.id || '';

  const where = ["p.account_status = 'active'"];
  const params: unknown[] = [];

  if (q) {
    where.push('(p.full_name LIKE ? OR p.username LIKE ? OR p.bio LIKE ? OR p.skills LIKE ? OR p.interests LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (country && country !== 'All') {
    where.push('p.country = ?');
    params.push(country);
  }
  if (skill) {
    where.push('(p.skills LIKE ? OR p.interests LIKE ?)');
    params.push(`%${skill}%`, `%${skill}%`);
  }

  const rows = db
    .prepare(
      `SELECT p.id, p.full_name, p.username, p.avatar_url, p.cover_url, p.bio, p.country, p.city,
              p.experience_level, p.interests, p.skills, p.github_url, p.created_at,
              (SELECT COUNT(*) FROM follows f WHERE f.following_id = p.id) as followers_count,
              (SELECT COUNT(*) FROM projects pr WHERE pr.owner_id = p.id) as projects_count,
              (SELECT COUNT(*) FROM posts po WHERE po.author_id = p.id AND po.is_deleted = 0) as posts_count,
              EXISTS(SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = p.id) as is_following
       FROM profiles p
       WHERE ${where.join(' AND ')}
       ORDER BY followers_count DESC, p.created_at DESC
       LIMIT 60`
    )
    .all(currentUserId, ...params)
    .map((r: any) => ({
      ...r,
      interests: JSON.parse(r.interests || '[]'),
      skills: JSON.parse(r.skills || '[]'),
      is_following: Boolean(r.is_following),
    }));

  res.json({ developers: rows });
});

socialRouter.get('/profiles/:username', optionalAuth, (req: AuthenticatedRequest, res) => {
  const currentUserId = req.user?.id || '';
  const profile = db
    .prepare(
      `SELECT id, full_name, username, avatar_url, cover_url, bio, country, city,
              experience_level, interests, skills, github_url, linkedin_url, portfolio_url, website_url,
              account_status, last_active_at, created_at
       FROM profiles WHERE username = ?`
    )
    .get(req.params.username) as any;

  if (!profile || (profile.account_status !== 'active' && profile.id !== currentUserId)) {
    res.status(404).json({ error: 'Developer profile not found.' });
    return;
  }

  const stats = {
    followers: (db.prepare(`SELECT COUNT(*) as c FROM follows WHERE following_id = ?`).get(profile.id) as { c: number }).c,
    following: (db.prepare(`SELECT COUNT(*) as c FROM follows WHERE follower_id = ?`).get(profile.id) as { c: number }).c,
    posts: (db.prepare(`SELECT COUNT(*) as c FROM posts WHERE author_id = ? AND is_deleted = 0`).get(profile.id) as { c: number }).c,
    projects: (db.prepare(`SELECT COUNT(*) as c FROM projects WHERE owner_id = ?`).get(profile.id) as { c: number }).c,
    answers: (db.prepare(`SELECT COUNT(*) as c FROM answers WHERE author_id = ?`).get(profile.id) as { c: number }).c,
    communities: (db.prepare(`SELECT COUNT(*) as c FROM community_members WHERE user_id = ? AND status = 'approved'`).get(profile.id) as { c: number }).c,
  };

  const isFollowing = Boolean(
    db.prepare(`SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?`).get(currentUserId, profile.id)
  );

  const followers = db
    .prepare(
      `SELECT p.id, p.full_name, p.username, p.avatar_url, p.country
       FROM follows f JOIN profiles p ON p.id = f.follower_id WHERE f.following_id = ? LIMIT 50`
    )
    .all(profile.id);

  const following = db
    .prepare(
      `SELECT p.id, p.full_name, p.username, p.avatar_url, p.country
       FROM follows f JOIN profiles p ON p.id = f.following_id WHERE f.follower_id = ? LIMIT 50`
    )
    .all(profile.id);

  res.json({
    profile: {
      ...profile,
      interests: JSON.parse(profile.interests || '[]'),
      skills: JSON.parse(profile.skills || '[]'),
      is_following: isFollowing,
      stats,
      followers,
      following,
    },
  });
});

socialRouter.patch('/profiles/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    full_name,
    bio,
    country,
    city,
    experience_level,
    interests,
    skills,
    github_url,
    linkedin_url,
    portfolio_url,
    website_url,
    avatar_url,
    cover_url,
  } = req.body || {};

  db.prepare(
    `UPDATE profiles SET
      full_name = COALESCE(NULLIF(?, ''), full_name),
      bio = COALESCE(?, bio),
      country = COALESCE(NULLIF(?, ''), country),
      city = COALESCE(?, city),
      experience_level = COALESCE(NULLIF(?, ''), experience_level),
      interests = COALESCE(?, interests),
      skills = COALESCE(?, skills),
      github_url = COALESCE(?, github_url),
      linkedin_url = COALESCE(?, linkedin_url),
      portfolio_url = COALESCE(?, portfolio_url),
      website_url = COALESCE(?, website_url),
      avatar_url = COALESCE(?, avatar_url),
      cover_url = COALESCE(?, cover_url),
      profile_completed = 1,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    full_name ? String(full_name).trim().slice(0, 100) : '',
    bio !== undefined ? String(bio).slice(0, 800) : null,
    country ? String(country).trim().slice(0, 80) : '',
    city !== undefined ? String(city).trim().slice(0, 80) : null,
    ['Beginner', 'Intermediate', 'Advanced', 'Professional'].includes(String(experience_level))
      ? String(experience_level)
      : '',
    Array.isArray(interests) ? JSON.stringify(interests.slice(0, 20)) : null,
    Array.isArray(skills) ? JSON.stringify(skills.slice(0, 25)) : null,
    github_url !== undefined ? sanitizeExternalUrl(github_url) : null,
    linkedin_url !== undefined ? sanitizeExternalUrl(linkedin_url) : null,
    portfolio_url !== undefined ? sanitizeExternalUrl(portfolio_url) : null,
    website_url !== undefined ? sanitizeExternalUrl(website_url) : null,
    typeof avatar_url === 'string' && avatar_url.startsWith('/uploads/') ? avatar_url : null,
    typeof cover_url === 'string' && cover_url.startsWith('/uploads/') ? cover_url : null,
    req.user!.id
  );

  res.json({ success: true });
});

socialRouter.patch('/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  const { theme, show_online_status, allow_direct_messages, profile_visibility } = req.body || {};
  db.prepare(
    `INSERT INTO user_settings (user_id, theme, show_online_status, allow_direct_messages, profile_visibility, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       theme = COALESCE(excluded.theme, user_settings.theme),
       show_online_status = COALESCE(excluded.show_online_status, user_settings.show_online_status),
       allow_direct_messages = COALESCE(excluded.allow_direct_messages, user_settings.allow_direct_messages),
       profile_visibility = COALESCE(excluded.profile_visibility, user_settings.profile_visibility),
       updated_at = datetime('now')`
  ).run(
    req.user!.id,
    theme === 'dark' ? 'dark' : 'light',
    show_online_status === false ? 0 : 1,
    allow_direct_messages === false ? 0 : 1,
    ['public', 'members', 'private'].includes(String(profile_visibility)) ? String(profile_visibility) : 'public'
  );
  res.json({ success: true });
});

socialRouter.post('/follows/:targetId', requireAuth, (req: AuthenticatedRequest, res) => {
  const targetId = String(req.params.targetId);
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'You cannot follow yourself.' });
    return;
  }
  const existing = db
    .prepare(`SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?`)
    .get(req.user!.id, targetId);
  if (existing) {
    db.prepare(`DELETE FROM follows WHERE follower_id = ? AND following_id = ?`).run(req.user!.id, targetId);
    res.json({ following: false });
  } else {
    db.prepare(`INSERT INTO follows (follower_id, following_id) VALUES (?, ?)`).run(req.user!.id, targetId);
    createAndEmitNotification({
      userId: targetId,
      actorId: req.user!.id,
      type: 'new_follower',
      title: 'New follower',
      message: `${req.user!.full_name} (@${req.user!.username}) started following you.`,
      linkUrl: `/profile/${req.user!.username}`,
    });
    res.json({ following: true });
  }
});
