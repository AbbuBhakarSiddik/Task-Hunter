-- 0004_finalize_week_rpc.sql
-- Idempotent weekly finalization: closes weeks once ended in ALL timezones
-- (Monday 12:00 UTC, after UTC-12 finishes Sunday 23:59:59),
-- updates consecutive week streaks, awards permanent badges,
-- and saves leaderboard ranks & real percentiles.

create or replace function public.finalize_week(p_week_start date)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_global_close timestamptz;
  v_prev_week    date := p_week_start - 7;
  v_active_count integer := 0;
  v_badges_awarded integer := 0;
  v_is_latest_finalized boolean := false;
begin
  if extract(isodow from p_week_start) <> 1 then
    raise exception 'week_start (%) must be a Monday.', p_week_start;
  end if;

  -- Global close: Sunday 23:59:59 in UTC-12 == Monday 12:00:00 UTC
  v_global_close := ((p_week_start + 7)::timestamp at time zone 'UTC') + interval '12 hours';
  if now() < v_global_close then
    return jsonb_build_object(
      'week_start', p_week_start,
      'status', 'skipped_not_closed_globally',
      'closes_at', v_global_close
    );
  end if;

  -- Serialize concurrent finalization calls for this week
  perform pg_advisory_xact_lock(
    hashtextextended('finalize_week:' || p_week_start::text, 0)
  );

  -- 1. Re-sync week metrics deterministically from daily_stats (in case anything lagged)
  update public.weekly_stats ws
  set
    planned_count    = agg.planned_count,
    completed_count  = agg.completed_count,
    successful_days  = agg.successful_days,
    completion_ratio = case
      when agg.planned_count = 0 then 0
      else round((agg.completed_count::numeric / agg.planned_count::numeric) * 100.0, 2)
    end,
    is_consistent    = (agg.successful_days >= 5),
    score            = public.compute_weekly_score(agg.successful_days, agg.completed_count, agg.planned_count),
    updated_at       = now()
  from (
    select
      ds.user_id,
      sum(ds.planned_count)::smallint as planned_count,
      sum(ds.completed_count)::smallint as completed_count,
      count(*) filter (where ds.is_successful)::smallint as successful_days
    from public.daily_stats ds
    where ds.week_start = p_week_start
    group by ds.user_id
  ) agg
  where ws.user_id = agg.user_id
    and ws.week_start = p_week_start;

  -- 2. Compute deterministic week_streak_at_close (safe to re-run!)
  with prev as (
    select user_id, coalesce(week_streak_at_close, 0) as prev_streak
    from public.weekly_stats
    where week_start = v_prev_week
      and is_consistent = true
  )
  update public.weekly_stats ws
  set
    week_streak_at_close = case
      when ws.is_consistent then coalesce(p.prev_streak, 0) + 1
      else 0
    end
  from (select id from public.profiles) u
  left join prev p on p.user_id = u.id
  where ws.week_start = p_week_start
    and ws.user_id = u.id;

  -- 3. Award permanent badges for reached milestones (1, 3, 8, 16, 26, 52)
  insert into public.user_badges (user_id, badge_id, achieved_week_start)
  select
    ws.user_id,
    b.id,
    p_week_start
  from public.weekly_stats ws
  join public.badges b
    on b.required_weeks <= coalesce(ws.week_streak_at_close, 0)
  where ws.week_start = p_week_start
    and ws.is_consistent = true
  on conflict (user_id, badge_id) do nothing;

  get diagnostics v_badges_awarded = row_count;

  -- 4. Count active users for real percentile (planned_count > 0 across ALL users)
  select count(*)::integer into v_active_count
  from public.weekly_stats
  where week_start = p_week_start
    and planned_count > 0;

  -- 5. Compute and save percentiles for ALL active users (NULL if < 20 active)
  with pct as (
    select
      ws.id,
      case
        when v_active_count < 20 then null::numeric(5, 2)
        else round(
          (percent_rank() over (order by ws.score asc) * 100.0)::numeric,
          2
        )
      end as pct_val
    from public.weekly_stats ws
    where ws.week_start = p_week_start
      and ws.planned_count > 0
  )
  update public.weekly_stats ws
  set percentile = pct.pct_val
  from pct
  where ws.id = pct.id;

  -- 6. Compute and save ranks for OPTED-IN active users only (ties: score DESC, successful_days DESC)
  update public.weekly_stats
  set rank = null
  where week_start = p_week_start;

  with ranked as (
    select
      ws.id,
      rank() over (order by ws.score desc, ws.successful_days desc)::integer as rnk
    from public.weekly_stats ws
    join public.profiles p on p.id = ws.user_id
    where ws.week_start = p_week_start
      and ws.planned_count > 0
      and p.leaderboard_opt_in = true
  )
  update public.weekly_stats ws
  set rank = ranked.rnk
  from ranked
  where ws.id = ranked.id;

  -- 7. Mark week finalized (idempotent)
  update public.weekly_stats
  set
    is_finalized = true,
    finalized_at = coalesce(finalized_at, now()),
    updated_at   = now()
  where week_start = p_week_start;

  -- 8. Update profiles.best_week_streak for anyone with a row this week
  update public.profiles p
  set
    best_week_streak = greatest(p.best_week_streak, coalesce(ws.week_streak_at_close, 0)),
    updated_at       = now()
  from public.weekly_stats ws
  where ws.week_start = p_week_start
    and ws.user_id = p.id;

  -- 9. Update profiles.current_week_streak when this is the latest finalized week
  select not exists (
    select 1 from public.weekly_stats
    where is_finalized = true
      and week_start > p_week_start
  ) into v_is_latest_finalized;

  if v_is_latest_finalized then
    update public.profiles p
    set
      current_week_streak = coalesce(ws.week_streak_at_close, 0),
      updated_at          = now()
    from (
      select id from public.profiles
    ) all_u
    left join public.weekly_stats ws
      on ws.user_id = all_u.id
     and ws.week_start = p_week_start
    where p.id = all_u.id
      and p.current_week_streak is distinct from coalesce(ws.week_streak_at_close, 0);
  end if;

  return jsonb_build_object(
    'week_start', p_week_start,
    'status', 'finalized',
    'active_users', v_active_count,
    'badges_awarded', v_badges_awarded
  );
end;
$$;

create or replace function public.finalize_closed_weeks()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_latest_closed_monday date;
  v_week date;
  v_results jsonb := '[]'::jsonb;
begin
  -- Latest Monday whose Sunday has passed in UTC-12 (Monday 12:00 UTC)
  v_latest_closed_monday := public.week_start_monday(
    ((now() - interval '12 hours') at time zone 'UTC')::date
  ) - 7;

  for v_week in
    select distinct ws.week_start
    from public.weekly_stats ws
    where ws.is_finalized = false
      and ws.week_start <= v_latest_closed_monday
    union
    select v_latest_closed_monday
    order by 1 asc
  loop
    v_results := v_results || public.finalize_week(v_week);
  end loop;

  return jsonb_build_object(
    'latest_closed_week', v_latest_closed_monday,
    'processed', v_results
  );
end;
$$;

-- Strictly server-side: only service_role may execute finalization RPCs
revoke all on function public.finalize_week(date) from public, anon, authenticated;
revoke all on function public.finalize_closed_weeks() from public, anon, authenticated;
grant execute on function public.finalize_week(date) to service_role;
grant execute on function public.finalize_closed_weeks() to service_role;
