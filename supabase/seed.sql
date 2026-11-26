-- PROGRAMMERS HUB - Structural Seed Data (No fake users or fake stats)

INSERT INTO public.roles (name, description, permissions) VALUES
  ('super_admin', 'Complete platform control, user/role administration, analytics, and audit logs', '["*"]'::jsonb),
  ('moderator', 'Review reported content, moderate discussions, warn/suspend violating accounts', '["moderate_content", "review_reports", "suspend_users"]'::jsonb),
  ('member', 'Standard developer community participation', '["create_content", "message", "join_communities"]'::jsonb)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.resource_categories (name, slug) VALUES
  ('Web Development', 'web-development'),
  ('Mobile Development', 'mobile-development'),
  ('Backend Development', 'backend-development'),
  ('Frontend Development', 'frontend-development'),
  ('Database Management', 'database-management'),
  ('Artificial Intelligence', 'artificial-intelligence'),
  ('Cybersecurity', 'cybersecurity'),
  ('Software Engineering', 'software-engineering'),
  ('UI/UX Design', 'ui-ux-design')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.communities (name, slug, description, category, visibility) VALUES
  ('Malawi Developers', 'malawi-developers', 'Central gathering place for software engineers, students, and builders across Lilongwe, Blantyre, Zomba, Mzuzu, and the Malawian diaspora.', 'Regional Hub', 'public'),
  ('African Developers', 'african-developers', 'Pan-African software engineering collective sharing architecture, open-source tooling, and cross-border remote collaborations.', 'Regional Hub', 'public'),
  ('JavaScript Developers', 'javascript-developers', 'Modern ECMAScript, Node.js, TypeScript patterns, browser APIs, and runtime engineering.', 'Web Development', 'public'),
  ('Python Programmers', 'python-programmers', 'Django, FastAPI, data pipelines, automation, and scientific computing in Python.', 'Backend Development', 'public'),
  ('PHP Developers', 'php-developers', 'Laravel, Symfony, modern PHP 8 architecture, and scalable backend services.', 'Backend Development', 'public'),
  ('Flutter Developers', 'flutter-developers', 'Cross-platform mobile and desktop experiences built with Flutter and Dart.', 'Mobile Development', 'public'),
  ('React Developers', 'react-developers', 'Component architecture, state management, Next.js, Vite, and performance tuning.', 'Frontend Development', 'public'),
  ('Android Developers', 'android-developers', 'Kotlin, Jetpack Compose, offline-first mobile architecture, and Play Store engineering.', 'Mobile Development', 'public'),
  ('AI & Machine Learning', 'ai-machine-learning', 'Practical ML engineering, LLM tooling, model evaluation, and applied research.', 'Artificial Intelligence', 'public'),
  ('Cybersecurity Community', 'cybersecurity-community', 'Application security, penetration testing, secure infrastructure, and threat modeling.', 'Cybersecurity', 'public'),
  ('Database Developers', 'database-developers', 'PostgreSQL internals, query optimization, schema normalization, and distributed storage.', 'Database Management', 'public'),
  ('UI/UX Designers', 'ui-ux-designers', 'Design systems, accessibility, typography, and developer-friendly product interfaces.', 'UI/UX Design', 'public')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.platform_settings (key, value) VALUES
  ('site_name', '"PROGRAMMERS HUB"'::jsonb),
  ('tagline', '"CONNECT. CODE. COLLABORATE. CREATE."'::jsonb),
  ('registration_open', 'true'::jsonb),
  ('require_resource_moderation', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;
