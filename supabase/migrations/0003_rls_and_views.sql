-- 0003_rls_and_views.sql
-- Row Level Security on every table, privilege hardening, and public leaderboard view

-- ---------------------------------------------------------------------------
-- Enable RLS on ALL 6 tables
-- ---------------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.tasks        enable row level security;
alter table public.daily_stats  enable row level security;
alter table public.weekly_stats enable row level security;
alter table public.badges       enable row level security;
alter table public.user_badges  enable row level security;

-- ---------------------------------------------------------------------------
-- Privilege hardening (defense-in-depth alongside RLS)
-- ---------------------------------------------------------------------------
revoke all on table public.profiles     from anon;
revoke all on table public.tasks        from anon;
revoke all on table public.daily_stats  from anon;
revoke all on table public.weekly_stats from anon;
revoke all on table public.badges       from anon;
revoke all on table public.user_badges  from anon;

-- Summary and reward tables are strictly read-only for authenticated users
revoke insert, update, delete, truncate on table public.daily_stats  from authenticated;
revoke insert, update, delete, truncate on table public.weekly_stats from authenticated;
revoke insert, update, delete, truncate on table public.badges       from authenticated;
revoke insert, update, delete, truncate on table public.user_badges  from authenticated;
revoke insert, delete, truncate on table public.profiles from authenticated;

grant select on table public.profiles     to authenticated;
grant update (display_name, timezone, target_pct, leaderboard_opt_in, onboarded) on table public.profiles to authenticated;
grant select, insert, update, delete on table public.tasks to authenticated;
grant select on table public.daily_stats  to authenticated;
grant select on table public.weekly_stats to authenticated;
grant select on table public.badges       to authenticated;
grant select on table public.user_badges  to authenticated;

-- ---------------------------------------------------------------------------
-- RLS Policies
-- ---------------------------------------------------------------------------

-- profiles: owner can read and update safe fields only
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- tasks: owner can read all own tasks; writes allowed ONLY for today in user's timezone
create policy tasks_select_own
  on public.tasks
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy tasks_insert_today_own
  on public.tasks
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and task_date = public.today_in_tz(
      (select p.timezone from public.profiles p where p.id = auth.uid())
    )
  );

create policy tasks_update_today_own
  on public.tasks
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and task_date = public.today_in_tz(
      (select p.timezone from public.profiles p where p.id = auth.uid())
    )
  )
  with check (
    auth.uid() = user_id
    and task_date = public.today_in_tz(
      (select p.timezone from public.profiles p where p.id = auth.uid())
    )
  );

create policy tasks_delete_today_own
  on public.tasks
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and task_date = public.today_in_tz(
      (select p.timezone from public.profiles p where p.id = auth.uid())
    )
  );

-- daily_stats: read-only own rows
create policy daily_stats_select_own
  on public.daily_stats
  for select
  to authenticated
  using (auth.uid() = user_id);

-- weekly_stats: read-only own rows
create policy weekly_stats_select_own
  on public.weekly_stats
  for select
  to authenticated
  using (auth.uid() = user_id);

-- badges: read-only catalog for authenticated users
create policy badges_select_authenticated
  on public.badges
  for select
  to authenticated
  using (true);

-- user_badges: read-only own earned badges (permanent)
create policy user_badges_select_own
  on public.user_badges
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Public Leaderboard View
-- Exposes ONLY public fields for opted-in users.
-- Never exposes user_id, email, timezone, target_pct, or task text.
-- Owned by migration role so it can aggregate across opted-in users safely
-- while RLS blocks direct reads of other users' rows.
-- ---------------------------------------------------------------------------
create or replace view public.weekly_leaderboard_view as
with all_active as (
  -- Active cohort for percentile: ALL users with planned_count > 0 that week
  select
    ws.user_id,
    ws.week_start,
    ws.score,
    ws.successful_days,
    ws.is_finalized,
    ws.rank as stored_rank,
    ws.percentile as stored_percentile,
    ws.week_streak_at_close,
    count(*) over (partition by ws.week_start)::integer as active_user_count,
    round(
      (percent_rank() over (partition by ws.week_start order by ws.score asc) * 100.0)::numeric,
      2
    ) as live_percentile
  from public.weekly_stats ws
  where ws.planned_count > 0
),
top_badges as (
  select distinct on (ub.user_id)
    ub.user_id,
    b.code as top_badge_code,
    b.name as top_badge_name
  from public.user_badges ub
  join public.badges b on b.id = ub.badge_id
  order by ub.user_id, b.required_weeks desc
),
opted_in as (
  select
    a.week_start,
    case
      when a.is_finalized and a.stored_rank is not null then a.stored_rank
      else rank() over (
        partition by a.week_start
        order by a.score desc, a.successful_days desc
      )::integer
    end as rank,
    p.display_name,
    a.score,
    a.successful_days,
    coalesce(a.week_streak_at_close, p.current_week_streak) as streak,
    tb.top_badge_code,
    tb.top_badge_name,
    a.is_finalized,
    (p.id = auth.uid()) as is_current_user,
    a.active_user_count,
    case
      when a.active_user_count < 20 then null::numeric(5, 2)
      when a.is_finalized and a.stored_percentile is not null then a.stored_percentile
      else a.live_percentile
    end as percentile
  from all_active a
  join public.profiles p on p.id = a.user_id
  left join top_badges tb on tb.user_id = a.user_id
  where p.leaderboard_opt_in = true
)
select
  week_start,
  rank,
  display_name,
  score,
  successful_days,
  streak,
  top_badge_code,
  top_badge_name,
  is_finalized,
  is_current_user,
  active_user_count,
  percentile
from opted_in;

revoke all on public.weekly_leaderboard_view from anon;
grant select on public.weekly_leaderboard_view to authenticated;

-- ---------------------------------------------------------------------------
-- Helper RPC so the Leaderboard page can always show the caller's own standing
-- (even if opted out or on another page) without exposing other users' IDs.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_week_standing(p_week_start date)
returns table (
  week_start        date,
  leaderboard_opt_in boolean,
  rank              integer,
  display_name      varchar(40),
  score             numeric(5, 2),
  successful_days   smallint,
  streak            integer,
  top_badge_code    varchar(32),
  top_badge_name    varchar(40),
  is_finalized      boolean,
  active_user_count integer,
  percentile        numeric(5, 2)
)
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with me as (
    select
      p.id,
      p.display_name,
      p.leaderboard_opt_in,
      p.current_week_streak
    from public.profiles p
    where p.id = auth.uid()
  ),
  all_active as (
    select
      ws.user_id,
      ws.score,
      ws.successful_days,
      ws.is_finalized,
      ws.percentile as stored_percentile,
      ws.week_streak_at_close,
      count(*) over ()::integer as active_user_count,
      round((percent_rank() over (order by ws.score asc) * 100.0)::numeric, 2) as live_percentile
    from public.weekly_stats ws
    where ws.week_start = p_week_start
      and ws.planned_count > 0
  ),
  my_rank as (
    select
      a.user_id,
      rank() over (order by a.score desc, a.successful_days desc)::integer as rnk
    from all_active a
    join public.profiles p on p.id = a.user_id
    where p.leaderboard_opt_in = true
  ),
  my_badge as (
    select b.code, b.name
    from public.user_badges ub
    join public.badges b on b.id = ub.badge_id
    where ub.user_id = auth.uid()
    order by b.required_weeks desc
    limit 1
  )
  select
    p_week_start as week_start,
    me.leaderboard_opt_in,
    case when me.leaderboard_opt_in then mr.rnk else null::integer end as rank,
    me.display_name,
    coalesce(a.score, 0.00::numeric(5, 2)) as score,
    coalesce(a.successful_days, 0::smallint) as successful_days,
    coalesce(a.week_streak_at_close, me.current_week_streak) as streak,
    mb.code as top_badge_code,
    mb.name as top_badge_name,
    coalesce(a.is_finalized, false) as is_finalized,
    coalesce((select count(*)::integer from all_active), 0) as active_user_count,
    case
      when a.user_id is null then null::numeric(5, 2)
      when a.active_user_count < 20 then null::numeric(5, 2)
      when a.is_finalized and a.stored_percentile is not null then a.stored_percentile
      else a.live_percentile
    end as percentile
  from me
  left join all_active a on a.user_id = me.id
  left join my_rank mr on mr.user_id = me.id
  left join my_badge mb on true;
$$;

revoke all on function public.get_my_week_standing(date) from public, anon;
grant execute on function public.get_my_week_standing(date) to authenticated;
