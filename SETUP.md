# Phase 1 Setup Guide — Supabase + Google OAuth

## 1. Create a Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. In **Project Settings → API**, copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY` (server-only, never commit)

## 2. Apply SQL Migrations (in order)
Run each file in **Supabase Dashboard → SQL Editor** (or via `supabase db push`):
1. `supabase/migrations/0001_init_schema.sql`
2. `supabase/migrations/0002_functions_triggers.sql`
3. `supabase/migrations/0003_rls_and_views.sql`
4. `supabase/migrations/0004_finalize_week_rpc.sql`

Confirm in **Table Editor**:
- All 6 tables exist: `profiles`, `tasks`, `daily_stats`, `weekly_stats`, `badges`, `user_badges`.
- `badges` contains 6 rows (`1, 3, 8, 16, 26, 52` weeks).
- Every table shows **RLS enabled**.

## 3. Configure Google OAuth (Google Cloud Console)
1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create/select a project.
2. Open **APIs & Services → OAuth consent screen**:
   - Choose **External**, fill in App name, User support email, and Developer contact email.
   - Add scopes: `openid`, `email`, `profile`.
   - Under **Test users**, add your Google email while in Testing mode.
3. Open **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**:
     - `http://localhost:3000`
     - `https://YOUR_VERCEL_DOMAIN.vercel.app` (add when deploying)
   - **Authorized redirect URIs**:
     - `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`
     (Copy the exact callback URL shown in Supabase → Authentication → Providers → Google.)
4. Copy the generated **Client ID** and **Client Secret**.

## 4. Enable Google Provider in Supabase
1. In **Supabase Dashboard → Authentication → Providers → Google**:
   - Toggle **Enable Google** ON.
   - Paste **Client ID** and **Client Secret**, then click **Save**.
2. In **Authentication → Providers → Email**:
   - Turn OFF Email sign-in/sign-up (app is Google sign-in only).
3. In **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000`
   - **Redirect URLs**: add:
     - `http://localhost:3000/auth/callback`
     - `https://YOUR_VERCEL_DOMAIN.vercel.app/auth/callback` (add when deploying)

## 5. Configure Local Environment
```bash
cp .env.example .env.local
```
Fill in your real Supabase keys and generate a strong random `CRON_SECRET`.

## 6. Run & Verify Phase 1
```bash
npm install
npm run dev
```
Test checklist:
- Visiting `/` redirects to `/login`.
- Clicking **Continue with Google** signs in and lands on `/onboarding`.
- Leaderboard opt-in defaults to **unchecked (No)**.
- Completing onboarding redirects to `/today` and displays the **Phase 1 Connection Check** card with **6 badges seeded**.
- Toggle light/dark mode and resize to mobile width to verify responsive bottom navigation.
- Quick RLS check in Supabase SQL Editor (replace UUID with your `auth.users.id`):
  - `profiles` has your row with `onboarded = true`, `leaderboard_opt_in = false`.
  - Trying to update `current_week_streak` or insert into `daily_stats` / `weekly_stats` / `user_badges` as `authenticated` fails with a permission/trigger error.
