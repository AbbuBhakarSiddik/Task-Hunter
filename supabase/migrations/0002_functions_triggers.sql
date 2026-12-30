-- 0002_functions_triggers.sql
-- Helper functions, auth profile provisioning, write guards, and O(1) stat rollups

-- ---------------------------------------------------------------------------
-- Utility functions
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.is_valid_timezone(p_tz text)
returns boolean
language sql
stable
set search_path = pg_catalog
as $$
  select exists (
    select 1
    from pg_timezone_names
    where name = p_tz
  );
$$;

create or replace function public.today_in_tz(p_tz text)
returns date
language sql
stable
as $$
  select (now() at time zone coalesce(nullif(p_tz, ''), 'UTC'))::date;
$$;

create or replace function public.week_start_monday(p_date date)
returns date
language sql
immutable
as $$
  select p_date - (extract(isodow from p_date)::int - 1);
$$;

create or replace function public.compute_weekly_score(
  p_successful_days integer,
  p_completed integer,
  p_planned integer
)
returns numeric(5, 2)
language sql
immutable
as $$
  select case
    when p_planned <= 0 then 0.00::numeric(5, 2)
    else round(
      (60.0 * least(greatest(p_successful_days, 0), 5) / 5.0)
      + (40.0 * least(greatest(p_completed, 0), p_planned)::numeric / p_planned::numeric),
      2
    )::numeric(5, 2)
  end;
$$;

-- ---------------------------------------------------------------------------
-- Auto-create profile row when a new Google user signs up
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_raw_name text;
  v_clean_name text;
begin
  v_raw_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, 'User'), '@', 1),
    'User'
  );

  v_clean_name := left(btrim(v_raw_name), 40);
  if char_length(v_clean_name) < 2 then
    v_clean_name := 'User';
  end if;

  insert into public.profiles (
    id,
    display_name,
    timezone,
    target_pct,
    leaderboard_opt_in,
    onboarded
  )
  values (
    new.id,
    v_clean_name,
    'UTC',
    80,
    false,
    false
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Profile write guard: prevent clients from modifying server-owned fields
-- and validate IANA timezone names
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_updates()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
begin
  new.display_name := btrim(new.display_name);
  if char_length(new.display_name) < 2 or char_length(new.display_name) > 40 then
    raise exception 'Display name must be between 2 and 40 characters.';
  end if;

  if not public.is_valid_timezone(new.timezone) then
    raise exception 'Invalid timezone: %', new.timezone;
  end if;

  -- Enforce client-immutability via current_user so SECURITY DEFINER triggers/RPCs
  -- owned by postgres can still update server-maintained streak columns.
  if current_user in ('authenticated', 'anon') then
    if new.id <> old.id then
      raise exception 'Profile ID cannot be changed.';
    end if;
    if new.current_week_streak <> old.current_week_streak
       or new.best_week_streak <> old.best_week_streak
       or new.current_day_streak <> old.current_day_streak
       or new.best_day_streak <> old.best_day_streak then
      raise exception 'Streak values are server-managed and cannot be modified.';
    end if;
    if new.created_at <> old.created_at then
      raise exception 'created_at cannot be modified.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_updates on public.profiles;
create trigger trg_guard_profile_updates
  before update on public.profiles
  for each row execute function public.guard_profile_updates();

-- ---------------------------------------------------------------------------
-- Task write guard:
-- - Clients may only INSERT / UPDATE / DELETE tasks for today in their timezone
-- - Max 20 tasks per user per day (serialized with advisory transaction lock)
-- - Trims title & manages completed_at
-- ---------------------------------------------------------------------------
create or replace function public.guard_task_writes()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz text;
  v_today date;
  v_task_count integer;
  v_enforce_today boolean;
begin
  v_enforce_today := (current_user in ('authenticated', 'anon'));

  if tg_op = 'DELETE' then
    select timezone into v_tz from public.profiles where id = old.user_id;
    v_today := public.today_in_tz(v_tz);
    if v_enforce_today and old.task_date <> v_today then
      raise exception 'Past and future days are read-only.';
    end if;
    return old;
  end if;

  -- INSERT or UPDATE
  select timezone into v_tz from public.profiles where id = new.user_id;
  if v_tz is null then
    raise exception 'User profile not found.';
  end if;
  v_today := public.today_in_tz(v_tz);

  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id then
      raise exception 'Task owner cannot be changed.';
    end if;
    if new.task_date <> old.task_date then
      raise exception 'Task date cannot be changed.';
    end if;
    if v_enforce_today and old.task_date <> v_today then
      raise exception 'Past and future days are read-only.';
    end if;
  else
    -- INSERT
    if v_enforce_today and new.task_date <> v_today then
      raise exception 'Tasks can only be added for today (%).', v_today;
    end if;

    -- Serialize concurrent inserts for the same user + date
    perform pg_advisory_xact_lock(
      hashtextextended(new.user_id::text || ':' || new.task_date::text, 0)
    );

    select count(*) into v_task_count
    from public.tasks
    where user_id = new.user_id
      and task_date = new.task_date;

    if v_task_count >= 20 then
      raise exception 'Daily limit reached: maximum 20 tasks per day.';
    end if;
  end if;

  new.title := btrim(new.title);
  if char_length(new.title) < 1 or char_length(new.title) > 140 then
    raise exception 'Task title must be between 1 and 140 characters.';
  end if;

  if new.is_completed then
    if tg_op = 'INSERT' or not old.is_completed then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    new.completed_at := null;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_task_writes on public.tasks;
create trigger trg_guard_task_writes
  before insert or update or delete on public.tasks
  for each row execute function public.guard_task_writes();

-- ---------------------------------------------------------------------------
-- Recompute daily successful-day streaks for one user (uses daily_stats only)
-- ---------------------------------------------------------------------------
create or replace function public.recompute_day_streaks(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_tz text;
  v_today date;
  v_best integer := 0;
  v_current integer := 0;
begin
  select timezone into v_tz from public.profiles where id = p_user_id;
  if v_tz is null then
    return;
  end if;
  v_today := public.today_in_tz(v_tz);

  -- Best consecutive successful days (gaps-and-islands)
  with ordered as (
    select
      date,
      date - (row_number() over (order by date))::int as grp
    from public.daily_stats
    where user_id = p_user_id
      and is_successful = true
  )
  select coalesce(max(cnt), 0) into v_best
  from (
    select count(*)::int as cnt
    from ordered
    group by grp
  ) runs;

  -- Current streak: ends today if today is successful, otherwise yesterday
  with anchor as (
    select case
      when exists (
        select 1 from public.daily_stats
        where user_id = p_user_id and date = v_today and is_successful = true
      ) then v_today
      else v_today - 1
    end as end_date
  ),
  ordered as (
    select
      ds.date,
      ds.date - (row_number() over (order by ds.date))::int as grp,
      a.end_date
    from public.daily_stats ds
    cross join anchor a
    where ds.user_id = p_user_id
      and ds.is_successful = true
      and ds.date <= a.end_date
  ),
  current_grp as (
    select grp
    from ordered
    where date = end_date
    limit 1
  )
  select coalesce(count(*)::int, 0) into v_current
  from ordered o
  join current_grp cg on cg.grp = o.grp;

  update public.profiles
  set
    current_day_streak = v_current,
    best_day_streak = greatest(best_day_streak, v_best),
    updated_at = now()
  where id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Recompute daily_stats (<=20 tasks) and weekly_stats (<=7 days)
-- ---------------------------------------------------------------------------
create or replace function public.recompute_stats_for_date(
  p_user_id uuid,
  p_date date
)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_week_start date := public.week_start_monday(p_date);
  v_tz text;
  v_today date;
  v_profile_target smallint;
  v_target smallint;
  v_planned smallint;
  v_completed smallint;
  v_ratio numeric(5, 2);
  v_successful boolean;
  v_w_planned smallint;
  v_w_completed smallint;
  v_w_successful_days smallint;
  v_w_ratio numeric(5, 2);
  v_w_consistent boolean;
  v_w_score numeric(5, 2);
begin
  select timezone, target_pct
    into v_tz, v_profile_target
  from public.profiles
  where id = p_user_id;

  -- User may have been deleted via cascade
  if v_tz is null then
    return;
  end if;

  v_today := public.today_in_tz(v_tz);

  -- Snapshot target_pct: use current profile target for today/new rows,
  -- keep existing snapshotted target for historical days
  select ds.target_pct into v_target
  from public.daily_stats ds
  where ds.user_id = p_user_id and ds.date = p_date;

  if v_target is null or p_date = v_today then
    v_target := v_profile_target;
  end if;

  -- Roll up today's tasks (bounded by max 20 rows via idx_tasks_user_date)
  select
    count(*)::smallint,
    count(*) filter (where is_completed)::smallint
  into v_planned, v_completed
  from public.tasks
  where user_id = p_user_id
    and task_date = p_date;

  if v_planned = 0 then
    delete from public.daily_stats
    where user_id = p_user_id and date = p_date;
  else
    v_ratio := round((v_completed::numeric / v_planned::numeric) * 100.0, 2);
    -- Exact integer comparison avoids floating-point rounding bugs
    v_successful := (v_planned >= 3) and (v_completed * 100 >= v_planned * v_target);

    insert into public.daily_stats (
      user_id, date, week_start, planned_count, completed_count,
      target_pct, completion_ratio, is_successful, updated_at
    )
    values (
      p_user_id, p_date, v_week_start, v_planned, v_completed,
      v_target, v_ratio, v_successful, now()
    )
    on conflict (user_id, date) do update
    set
      week_start       = excluded.week_start,
      planned_count    = excluded.planned_count,
      completed_count  = excluded.completed_count,
      target_pct       = excluded.target_pct,
      completion_ratio = excluded.completion_ratio,
      is_successful    = excluded.is_successful,
      updated_at       = now();
  end if;

  -- Roll up week's daily_stats (bounded by max 7 rows via idx_daily_stats_user_week)
  select
    coalesce(sum(planned_count), 0)::smallint,
    coalesce(sum(completed_count), 0)::smallint,
    count(*) filter (where is_successful)::smallint
  into v_w_planned, v_w_completed, v_w_successful_days
  from public.daily_stats
  where user_id = p_user_id
    and week_start = v_week_start;

  if v_w_planned = 0 then
    delete from public.weekly_stats
    where user_id = p_user_id
      and week_start = v_week_start
      and is_finalized = false;
  else
    v_w_ratio := round((v_w_completed::numeric / v_w_planned::numeric) * 100.0, 2);
    v_w_consistent := (v_w_successful_days >= 5);
    v_w_score := public.compute_weekly_score(v_w_successful_days, v_w_completed, v_w_planned);

    insert into public.weekly_stats (
      user_id, week_start, planned_count, completed_count,
      successful_days, completion_ratio, is_consistent, score, updated_at
    )
    values (
      p_user_id, v_week_start, v_w_planned, v_w_completed,
      v_w_successful_days, v_w_ratio, v_w_consistent, v_w_score, now()
    )
    on conflict (user_id, week_start) do update
    set
      planned_count    = excluded.planned_count,
      completed_count  = excluded.completed_count,
      successful_days  = excluded.successful_days,
      completion_ratio = excluded.completion_ratio,
      is_consistent    = excluded.is_consistent,
      score            = excluded.score,
      updated_at       = now();
  end if;

  perform public.recompute_day_streaks(p_user_id);
end;
$$;

create or replace function public.handle_task_stats_rollup()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_stats_for_date(old.user_id, old.task_date);
  else
    perform public.recompute_stats_for_date(new.user_id, new.task_date);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_task_stats_rollup on public.tasks;
create trigger trg_task_stats_rollup
  after insert or update or delete on public.tasks
  for each row execute function public.handle_task_stats_rollup();

-- When user changes target_pct, update TODAY's stats snapshot only (past stays untouched)
create or replace function public.handle_profile_target_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_today date;
begin
  if new.target_pct is distinct from old.target_pct then
    v_today := public.today_in_tz(new.timezone);
    if exists (
      select 1 from public.daily_stats
      where user_id = new.id and date = v_today
    ) then
      perform public.recompute_stats_for_date(new.id, v_today);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_profile_target_change on public.profiles;
create trigger trg_profile_target_change
  after update of target_pct on public.profiles
  for each row execute function public.handle_profile_target_change();

-- Lock down internal helper functions from direct RPC execution by clients
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.guard_profile_updates() from public, anon, authenticated;
revoke all on function public.guard_task_writes() from public, anon, authenticated;
revoke all on function public.recompute_day_streaks(uuid) from public, anon, authenticated;
revoke all on function public.recompute_stats_for_date(uuid, date) from public, anon, authenticated;
revoke all on function public.handle_task_stats_rollup() from public, anon, authenticated;
revoke all on function public.handle_profile_target_change() from public, anon, authenticated;
