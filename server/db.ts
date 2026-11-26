import crypto from 'crypto';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'programmers_hub.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase(): void {
  db.exec(`
    -- Roles & Users
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE CHECK (name IN ('super_admin', 'moderator', 'member')),
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      avatar_url TEXT,
      cover_url TEXT,
      bio TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT 'Malawi',
      city TEXT NOT NULL DEFAULT '',
      experience_level TEXT NOT NULL DEFAULT 'Beginner' CHECK (experience_level IN ('Beginner', 'Intermediate', 'Advanced', 'Professional')),
      interests TEXT NOT NULL DEFAULT '[]',
      skills TEXT NOT NULL DEFAULT '[]',
      github_url TEXT DEFAULT '',
      linkedin_url TEXT DEFAULT '',
      portfolio_url TEXT DEFAULT '',
      website_url TEXT DEFAULT '',
      account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'banned')),
      profile_completed INTEGER NOT NULL DEFAULT 0,
      email_verified INTEGER NOT NULL DEFAULT 0,
      last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);
    CREATE INDEX IF NOT EXISTS idx_profiles_country ON profiles(country);
    CREATE INDEX IF NOT EXISTS idx_profiles_status ON profiles(account_status);

    CREATE TABLE IF NOT EXISTS user_roles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      assigned_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, role_id)
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('dark', 'light')),
      show_online_status INTEGER NOT NULL DEFAULT 1,
      allow_direct_messages INTEGER NOT NULL DEFAULT 1,
      profile_visibility TEXT NOT NULL DEFAULT 'public' CHECK (profile_visibility IN ('public', 'members', 'private')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Posts & Social
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      post_type TEXT NOT NULL DEFAULT 'text',
      category TEXT NOT NULL DEFAULT 'General Programming',
      title TEXT DEFAULT '',
      content TEXT NOT NULL,
      code_snippet TEXT DEFAULT '',
      code_language TEXT DEFAULT 'typescript',
      external_url TEXT DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);
    CREATE INDEX IF NOT EXISTS idx_posts_category ON posts(category);
    CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);

    CREATE TABLE IF NOT EXISTS post_media (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      media_url TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'image',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at);

    CREATE TABLE IF NOT EXISTS post_likes (
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS comment_likes (
      comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (comment_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      following_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (follower_id, following_id),
      CHECK (follower_id <> following_id)
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL CHECK (target_type IN ('post', 'project', 'resource', 'opportunity')),
      target_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, target_type, target_id)
    );

    -- Projects
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      thumbnail_url TEXT DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Web Application',
      technologies TEXT NOT NULL DEFAULT '[]',
      github_url TEXT DEFAULT '',
      live_demo_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'In Development' CHECK (status IN ('Planning', 'In Development', 'Completed', 'Maintenance')),
      is_featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id);
    CREATE INDEX IF NOT EXISTS idx_projects_featured ON projects(is_featured, created_at DESC);

    CREATE TABLE IF NOT EXISTS project_images (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      caption TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS project_likes (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (project_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS project_comments (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Communities
    CREATE TABLE IF NOT EXISTS communities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      logo_url TEXT DEFAULT '',
      cover_url TEXT DEFAULT '',
      category TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
      rules TEXT NOT NULL DEFAULT '[]',
      created_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_members (
      community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'moderator', 'member')),
      status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (community_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_posts (
      id TEXT PRIMARY KEY,
      community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT DEFAULT '',
      content TEXT NOT NULL,
      code_snippet TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_announcements (
      id TEXT PRIMARY KEY,
      community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_resources (
      id TEXT PRIMARY KEY,
      community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Messaging
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      is_group INTEGER NOT NULL DEFAULT 0,
      name TEXT DEFAULT '',
      description TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      community_id TEXT REFERENCES communities(id) ON DELETE CASCADE,
      created_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversation_members (
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_read_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (conversation_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_conv_members_user ON conversation_members(user_id);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      reply_to_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
      message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'file', 'code')),
      content TEXT NOT NULL,
      code_language TEXT DEFAULT '',
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS message_attachments (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      file_url TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS message_reads (
      message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      read_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (message_id, user_id)
    );

    -- Q&A
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      code_snippet TEXT DEFAULT '',
      code_language TEXT DEFAULT 'typescript',
      screenshot_url TEXT DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      accepted_answer_id TEXT,
      views_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      code_snippet TEXT DEFAULT '',
      is_helpful INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS answer_votes (
      answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      vote INTEGER NOT NULL CHECK (vote IN (-1, 1)),
      PRIMARY KEY (answer_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS answer_comments (
      id TEXT PRIMARY KEY,
      answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      actor_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link_url TEXT DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      in_app_follows INTEGER NOT NULL DEFAULT 1,
      in_app_likes INTEGER NOT NULL DEFAULT 1,
      in_app_comments INTEGER NOT NULL DEFAULT 1,
      in_app_messages INTEGER NOT NULL DEFAULT 1,
      in_app_answers INTEGER NOT NULL DEFAULT 1,
      in_app_announcements INTEGER NOT NULL DEFAULT 1,
      email_digest INTEGER NOT NULL DEFAULT 0
    );

    -- Opportunities
    CREATE TABLE IF NOT EXISTS opportunities (
      id TEXT PRIMARY KEY,
      publisher_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      organization TEXT NOT NULL,
      description TEXT NOT NULL,
      opportunity_type TEXT NOT NULL,
      required_skills TEXT NOT NULL DEFAULT '[]',
      location TEXT NOT NULL DEFAULT 'Remote',
      work_mode TEXT NOT NULL DEFAULT 'Remote' CHECK (work_mode IN ('Remote', 'Onsite', 'Hybrid')),
      application_url TEXT NOT NULL,
      deadline TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS opportunity_applications (
      id TEXT PRIMARY KEY,
      opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
      applicant_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(opportunity_id, applicant_id)
    );

    -- Resources
    CREATE TABLE IF NOT EXISTS resource_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS resources (
      id TEXT PRIMARY KEY,
      submitted_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      category_name TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      url TEXT DEFAULT '',
      code_snippet TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Admin & Moderation
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigating', 'resolved', 'dismissed')),
      reviewed_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      resolution_note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS moderation_actions (
      id TEXT PRIMARY KEY,
      moderator_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      target_user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      report_id TEXT REFERENCES reports(id) ON DELETE SET NULL,
      action_type TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed structural roles, categories, communities, and default settings (no fake users/stats)
  const insertRole = db.prepare(`INSERT OR IGNORE INTO roles (id, name, description) VALUES (?, ?, ?)`);
  insertRole.run('role-super-admin', 'super_admin', 'Complete platform access and system governance');
  insertRole.run('role-moderator', 'moderator', 'Content moderation and community safety review');
  insertRole.run('role-member', 'member', 'Standard community participation');

  const categories = [
    ['cat-web', 'Web Development', 'web-development'],
    ['cat-mobile', 'Mobile Development', 'mobile-development'],
    ['cat-backend', 'Backend Development', 'backend-development'],
    ['cat-frontend', 'Frontend Development', 'frontend-development'],
    ['cat-db', 'Database Management', 'database-management'],
    ['cat-ai', 'Artificial Intelligence', 'artificial-intelligence'],
    ['cat-sec', 'Cybersecurity', 'cybersecurity'],
    ['cat-eng', 'Software Engineering', 'software-engineering'],
    ['cat-uiux', 'UI/UX Design', 'ui-ux-design'],
  ];
  const insertCat = db.prepare(`INSERT OR IGNORE INTO resource_categories (id, name, slug) VALUES (?, ?, ?)`);
  for (const [id, name, slug] of categories) {
    insertCat.run(id, name, slug);
  }

  const starterCommunities = [
    ['comm-malawi', 'Malawi Developers', 'malawi-developers', 'Central hub for programmers, university CS students, and software builders across Lilongwe, Blantyre, Zomba, Mzuzu, and the Malawian diaspora.', 'Regional Hub'],
    ['comm-africa', 'African Developers', 'african-developers', 'Pan-African software engineering collective connecting builders across the continent for open source and cross-border collaboration.', 'Regional Hub'],
    ['comm-js', 'JavaScript Developers', 'javascript-developers', 'Modern ECMAScript, TypeScript, Node.js runtimes, and full-stack web tooling.', 'Web Development'],
    ['comm-python', 'Python Programmers', 'python-programmers', 'Django, FastAPI, automation scripts, data pipelines, and applied computing.', 'Backend Development'],
    ['comm-php', 'PHP Developers', 'php-developers', 'Laravel, Symfony, modern PHP 8 architecture, and production APIs.', 'Backend Development'],
    ['comm-flutter', 'Flutter Developers', 'flutter-developers', 'Cross-platform Android, iOS, and web experiences built with Dart and Flutter.', 'Mobile Development'],
    ['comm-react', 'React Developers', 'react-developers', 'Component architecture, hooks, state management, Vite, and frontend performance.', 'Frontend Development'],
    ['comm-android', 'Android Developers', 'android-developers', 'Kotlin, Jetpack Compose, offline-first sync, and mobile systems.', 'Mobile Development'],
    ['comm-ai', 'AI & Machine Learning', 'ai-machine-learning', 'Practical machine learning, applied AI systems, evaluation, and model engineering.', 'Artificial Intelligence'],
    ['comm-sec', 'Cybersecurity Community', 'cybersecurity-community', 'Application security, defensive architecture, auditing, and threat modeling.', 'Cybersecurity'],
    ['comm-db', 'Database Developers', 'database-developers', 'PostgreSQL, SQLite, schema normalization, indexing, and query optimization.', 'Database Management'],
    ['comm-uiux', 'UI/UX Designers', 'ui-ux-designers', 'Design systems, typography, accessibility, and developer product ergonomics.', 'UI/UX Design'],
  ];
  const insertComm = db.prepare(`
    INSERT OR IGNORE INTO communities (id, name, slug, description, category, visibility, rules)
    VALUES (?, ?, ?, ?, ?, 'public', ?)
  `);
  const insertConv = db.prepare(`
    INSERT OR IGNORE INTO conversations (id, is_group, name, description, community_id)
    VALUES (?, 1, ?, ?, ?)
  `);
  const defaultRules = JSON.stringify([
    'Be constructive and respectful in technical critiques.',
    'Share reproducible context or code snippets when asking for help.',
    'No spam, unauthorized self-promotion, or plagiarized work.',
  ]);
  for (const [id, name, slug, desc, cat] of starterCommunities) {
    insertComm.run(id, name, slug, desc, cat, defaultRules);
    insertConv.run(`conv-${id}`, `${name} Chat`, `Live community discussion channel for ${name}`, id);
  }

  const insertSetting = db.prepare(`INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)`);
  insertSetting.run('site_name', JSON.stringify('PROGRAMMERS HUB'));
  insertSetting.run('tagline', JSON.stringify('CONNECT. CODE. COLLABORATE. CREATE.'));
  insertSetting.run('registration_open', JSON.stringify(true));
  insertSetting.run('require_resource_moderation', JSON.stringify(false));

  seedDemoAccounts();
}

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function seedDemoAccounts(): void {
  const alreadySeeded = db
    .prepare(`SELECT value FROM platform_settings WHERE key = 'demo_accounts_seeded'`)
    .get();
  if (alreadySeeded) return;

  const demoUsers = [
    {
      id: 'demo-user-member',
      full_name: 'Chisomo Banda',
      username: 'chisomo_dev',
      email: 'chisomo@programmershub.dev',
      password: 'Password123!',
      bio: 'Full-stack TypeScript & React engineer building offline-first fintech and community apps in Lilongwe.',
      country: 'Malawi',
      city: 'Lilongwe',
      experience_level: 'Intermediate',
      interests: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL'],
      skills: ['TypeScript', 'React', 'Node.js', 'SQLite', 'Tailwind CSS'],
      roles: ['role-member'],
      communities: ['comm-malawi', 'comm-js', 'comm-react'],
    },
    {
      id: 'demo-user-mod',
      full_name: 'Thandiwe Phiri',
      username: 'thandiwe_mod',
      email: 'thandiwe@programmershub.dev',
      password: 'Password123!',
      bio: 'Backend systems engineer & Python mentor helping developers ship reliable APIs and clean architectures.',
      country: 'Malawi',
      city: 'Blantyre',
      experience_level: 'Advanced',
      interests: ['Python', 'APIs', 'PostgreSQL', 'Cybersecurity', 'DevOps'],
      skills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker', 'Linux'],
      roles: ['role-member', 'role-moderator'],
      communities: ['comm-malawi', 'comm-python', 'comm-sec'],
    },
    {
      id: 'demo-user-admin',
      full_name: 'Kondwani Mwale',
      username: 'admin_hub',
      email: 'admin@programmershub.dev',
      password: 'AdminPassword123!',
      bio: 'Platform architect and community steward for Programmers Hub.',
      country: 'Malawi',
      city: 'Zomba',
      experience_level: 'Professional',
      interests: ['Software Engineering', 'TypeScript', 'AI & Machine Learning', 'Databases'],
      skills: ['TypeScript', 'Python', 'PostgreSQL', 'System Design', 'Security'],
      roles: ['role-member', 'role-super-admin'],
      communities: ['comm-malawi', 'comm-africa', 'comm-js', 'comm-ai'],
    },
  ];

  const tx = db.transaction(() => {
    const findExisting = db.prepare(`SELECT id FROM profiles WHERE id = ? OR username = ? OR email = ?`);
    const insertProfile = db.prepare(`
      INSERT INTO profiles (
        id, full_name, username, email, password_hash, bio, country, city,
        experience_level, interests, skills, profile_completed, email_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
    `);
    const insertRole = db.prepare(`INSERT OR IGNORE INTO user_roles (id, user_id, role_id) VALUES (?, ?, ?)`);
    const insertSettings = db.prepare(`INSERT OR IGNORE INTO user_settings (user_id, theme) VALUES (?, 'light')`);
    const insertNotifs = db.prepare(`INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)`);
    const insertCommMember = db.prepare(
      `INSERT OR IGNORE INTO community_members (community_id, user_id, role, status) VALUES (?, ?, ?, 'approved')`
    );
    const insertConvMember = db.prepare(
      `INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, ?)`
    );

    for (const u of demoUsers) {
      if (findExisting.get(u.id, u.username, u.email)) continue;

      insertProfile.run(
        u.id,
        u.full_name,
        u.username,
        u.email,
        hashSeedPassword(u.password),
        u.bio,
        u.country,
        u.city,
        u.experience_level,
        JSON.stringify(u.interests),
        JSON.stringify(u.skills)
      );

      for (const roleId of u.roles) {
        insertRole.run(crypto.randomUUID(), u.id, roleId);
      }
      insertSettings.run(u.id);
      insertNotifs.run(u.id);

      const memberRole = u.roles.includes('role-super-admin') ? 'admin' : 'member';
      for (const commId of u.communities) {
        insertCommMember.run(commId, u.id, memberRole);
        insertConvMember.run(`conv-${commId}`, u.id, memberRole);
      }
    }

    db.prepare(`INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('demo_accounts_seeded', 'true')`).run();
  });

  tx();
}
