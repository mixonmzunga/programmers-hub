# PROGRAMMERS HUB — Production Deployment Guide

## 1. Environment Variables
Configure the following variables in your hosting provider (Vercel, Cloud Run, or Node server). Never commit `.env` files containing real secrets.

- `APP_URL`: Public origin URL of the deployed application.
- `VITE_SUPABASE_URL`: Your Supabase project URL (optional for Supabase-hosted mode).
- `VITE_SUPABASE_ANON_KEY`: Your Supabase anonymous public key.
- `SUPABASE_SERVICE_ROLE_KEY`: Server-only Supabase service role key (never expose to client).
- `ADMIN_PASSCODE`: Server-side administrator bootstrap passcode.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional SMTP credentials for transactional email verification and notifications.

## 2. Supabase Database Setup
Run the migrations in order inside the Supabase SQL Editor or via Supabase CLI:
1. `supabase db push` or execute `supabase/migrations/001_initial_schema.sql`
2. Execute `supabase/migrations/002_rls_policies.sql`
3. Execute `supabase/migrations/003_storage_and_realtime.sql`
4. Execute `supabase/seed.sql` to populate roles, resource categories, and starter communities.

## 3. Build & Run Commands
- Install dependencies: `npm install`
- Development server (Express + WebSockets + Vite): `npm run dev`
- Production build: `npm run build`
- Production server: `npm start`

## 4. Production Security Checklist
- [ ] Set `ADMIN_PASSCODE` in server secrets before public launch.
- [ ] Enable HTTPS and verify `Secure; SameSite=None; Partitioned` session cookies.
- [ ] Confirm RLS is enabled on all Supabase PostgreSQL tables when using Supabase directly.
- [ ] Schedule automated daily PostgreSQL/SQLite backups and point-in-time recovery.
- [ ] Configure custom domain DNS and SSL certificates.
