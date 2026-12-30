-- 0001_init_schema.sql
-- Core schema for Daily Task Tracker (text-only, UUID keys, DATE calendar boundaries)

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users, cascades on account deletion)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  display_name        varchar(40) not null check (char_length(btrim(display_name)) between 2 and 40),
  timezone            varchar(64) not null default 'UTC',
  target_pct          smallint not null default 80 check (target_pct between 1 and 100),
  leaderboard_opt_in  boolean not null default false,
  onboarded           boolean not null default false,
  -- Server-maintained streak columns (blocked from direct client edits by trigger)
  current_week_streak integer not null default 0 check (current_week_streak >= 0),
  best_week_streak    integer not null default 0 check (best_week_streak >= 0),
  current_day_streak  integer not null default 0 check (current_day_streak >= 0),
  best_day_streak     integer not null default 0 check (best_day_streak >= 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. tasks (text-only, max 140 chars, max 20/day enforced in trigger)
-- ---------------------------------------------------------------------------
create table public.tasks (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete cascade,
  task_date           date not null,
  title               varchar(140) not null check (char_length(btrim(title)) between 1 and 140),
  is_completed        boolean not null default false,
  completed_at        timestamptz,
  copied_from_task_id uuid references public.tasks (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index idx_tasks_user_date
  on public.tasks (user_id, task_date);

-- Prevent copying the exact same unfinished source task twice on the same day
create unique index idx_tasks_unique_copy_per_day
  on public.tasks (user_id, task_date, copied_from_task_id)
  where copied_from_task_id is not null;

-- ---------------------------------------------------------------------------
-- 3. daily_stats (summary table updated atomically by trigger on tasks)
-- ---------------------------------------------------------------------------
create table public.daily_stats (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  date             date not null,
  week_start       date not null check (extract(isodow from week_start) = 1),
  planned_count    smallint not null default 0 check (planned_count between 0 and 20),
  completed_count  smallint not null default 0 check (completed_count between 0 and planned_count),
  target_pct       smallint not null default 80 check (target_pct between 1 and 100),
  completion_ratio numeric(5, 2) not null default 0 check (completion_ratio between 0 and 100),
  is_successful    boolean not null default false,
  updated_at       timestamptz not null default now(),
  constraint uq_daily_stats_user_date unique (user_id, date)
);

create index idx_daily_stats_user_week
  on public.daily_stats (user_id, week_start);

-- ---------------------------------------------------------------------------
-- 4. weekly_stats (Monday-Sunday summary table for dashboard & leaderboard)
-- ---------------------------------------------------------------------------
create table public.weekly_stats (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles (id) on delete cascade,
  week_start           date not null check (extract(isodow from week_start) = 1),
  planned_count        smallint not null default 0 check (planned_count >= 0),
  completed_count      smallint not null default 0 check (completed_count between 0 and planned_count),
  successful_days      smallint not null default 0 check (successful_days between 0 and 7),
  completion_ratio     numeric(5, 2) not null default 0 check (completion_ratio between 0 and 100),
  is_consistent        boolean not null default false,
  score                numeric(5, 2) not null default 0 check (score between 0 and 100),
  rank                 integer check (rank is null or rank >= 1),
  percentile           numeric(5, 2) check (percentile is null or (percentile between 0 and 100)),
  week_streak_at_close integer check (week_streak_at_close is null or week_streak_at_close >= 0),
  is_finalized         boolean not null default false,
  finalized_at         timestamptz,
  updated_at           timestamptz not null default now(),
  constraint uq_weekly_stats_user_week unique (user_id, week_start)
);

create index idx_weekly_stats_week_score
  on public.weekly_stats (week_start, score desc, successful_days desc);

-- ---------------------------------------------------------------------------
-- 5. badges (catalog of permanent consecutive-consistent-week badges)
-- ---------------------------------------------------------------------------
create table public.badges (
  id             uuid primary key default gen_random_uuid(),
  code           varchar(32) not null unique,
  name           varchar(40) not null,
  description    varchar(140) not null,
  required_weeks smallint not null unique check (required_weeks > 0),
  sort_order     smallint not null unique
);

insert into public.badges (code, name, description, required_weeks, sort_order)
values
  ('streak_1w',  'First Spark',      'Complete 1 consistent week (5+ successful days).',           1,  1),
  ('streak_3w',  'Momentum Builder', 'Maintain 3 consecutive consistent weeks.',                   3,  2),
  ('streak_8w',  'Steady Hand',      'Maintain 8 consecutive consistent weeks.',                   8,  3),
  ('streak_16w', 'Quarter Champion', 'Maintain 16 consecutive consistent weeks.',                 16,  4),
  ('streak_26w', 'Half-Year Anchor', 'Maintain 26 consecutive consistent weeks.',                 26,  5),
  ('streak_52w', 'Iron Year',        'Maintain 52 consecutive consistent weeks.',                 52,  6)
on conflict (code) do update
set
  name           = excluded.name,
  description    = excluded.description,
  required_weeks = excluded.required_weeks,
  sort_order     = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- 6. user_badges (permanent awards — never revoked)
-- ---------------------------------------------------------------------------
create table public.user_badges (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete cascade,
  badge_id            uuid not null references public.badges (id) on delete cascade,
  achieved_week_start date not null check (extract(isodow from achieved_week_start) = 1),
  earned_at           timestamptz not null default now(),
  constraint uq_user_badges_user_badge unique (user_id, badge_id)
);

create index idx_user_badges_user_earned
  on public.user_badges (user_id, earned_at desc);
