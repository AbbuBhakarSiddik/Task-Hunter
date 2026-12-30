# Deployment Guide — Vercel + Supabase

## 1. Push to GitHub
Make sure `.env.local` is **not** committed (already ignored in `.gitignore`).
```powershell
git init
git add .
git commit -m "Initial release: Task Hunter"
git remote add origin https://github.com/YOUR_USER/daily-task-tracker.git
git push -u origin main
```

## 2. Import to Vercel
1. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import your repo.
2. Add these **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL` — `https://YOUR_PROJECT_REF.supabase.co` (base URL only, no `/rest/v1/`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — your `sb_publishable_...` key
   - `SUPABASE_SERVICE_ROLE_KEY` — your `sb_secret_...` key (server-only)
   - `NEXT_PUBLIC_SITE_URL` — `https://YOUR_APP.vercel.app`
   - `CRON_SECRET` — generate a random 32+ char string:
     ```powershell
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
3. Click **Deploy**.

## 3. Update Google OAuth & Supabase URLs for Production
1. **Google Cloud Console → Credentials → OAuth client**:
   - Add **Authorized JavaScript origin**: `https://YOUR_APP.vercel.app`
   - Keep **Authorized redirect URI**: `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`
2. **Google Cloud Console → OAuth consent screen**:
   - Click **Publish App** when ready for users beyond test users.
3. **Supabase → Authentication → URL Configuration**:
   - Set **Site URL** to `https://YOUR_APP.vercel.app`
   - Add to **Redirect URLs**: `https://YOUR_APP.vercel.app/auth/callback`

## 4. Verify the Weekly Finalization Cron
`vercel.json` schedules:
- Path: `/api/cron/finalize-week`
- Schedule: `15 12 * * 1` (every **Monday at 12:15 UTC**, safely after UTC-12 finishes Sunday)

Vercel automatically sends `Authorization: Bearer $CRON_SECRET`.  
*(Note: on Vercel Hobby plans, cron runs once per day/week at most; weekly Monday 12:15 UTC is supported. You can also test manually with `curl` using `Authorization: Bearer YOUR_CRON_SECRET`.)*

## 5. Production Smoke Test
- Open `https://YOUR_APP.vercel.app` → redirects to `/login`
- Sign in with Google → lands on `/today` (or `/onboarding` for new users)
- Add, toggle, edit, delete tasks → check snappy response
- Open `/dashboard`, `/badges`, `/leaderboard`, `/settings`
- Verify unauthenticated `GET /api/cron/finalize-week` returns `401 Unauthorized`
- Confirm `/api/cron/finalize-week` with `Authorization: Bearer <CRON_SECRET>` returns `200 { ok: true }`
