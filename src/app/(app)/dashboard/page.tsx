import { redirect } from "next/navigation";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Flame, Minus } from "lucide-react";
import { getCurrentProfile, getServerAuth } from "@/lib/supabase/queries";
import {
  formatShortDate,
  getTodayInTimezone,
  getWeekStartMonday,
  shiftDate,
} from "@/lib/domain/dates";
import {
  buildHeatmapWeeks,
  buildLast8WeeksSeries,
  computeCompletionRatio,
  computeImprovementLevel,
  computeWeeklyScore,
  isConsistentWeek,
} from "@/lib/domain/scoring";
import { WeeklyTrendChart } from "@/components/dashboard/weekly-trend-chart";
import { ActivityHeatmap } from "@/components/dashboard/activity-heatmap";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { supabase, user } = await getServerAuth();
  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile) redirect("/onboarding");

  const today = getTodayInTimezone(profile.timezone);
  const currentWeekStart = getWeekStartMonday(today);
  const currentWeekEnd = shiftDate(currentWeekStart, 6);
  const monthPrefix = today.slice(0, 7); // YYYY-MM

  const heatmapStart = shiftDate(currentWeekStart, -15 * 7); // 16 weeks total
  const trendStart = shiftDate(currentWeekStart, -7 * 7); // 8 weeks total

  // Reads ONLY summary tables — NEVER scans tasks
  const [{ data: dailyRows, error: dailyErr }, { data: weeklyRows, error: weeklyErr }] =
    await Promise.all([
      supabase
        .from("daily_stats")
        .select("date, planned_count, completed_count, completion_ratio, target_pct, is_successful")
        .eq("user_id", user.id)
        .gte("date", heatmapStart)
        .lte("date", today)
        .order("date", { ascending: true }),
      supabase
        .from("weekly_stats")
        .select(
          "week_start, planned_count, completed_count, successful_days, completion_ratio, score, is_consistent"
        )
        .eq("user_id", user.id)
        .gte("week_start", trendStart)
        .lte("week_start", currentWeekStart)
        .order("week_start", { ascending: true }),
    ]);

  if (dailyErr) throw new Error(dailyErr.message);
  if (weeklyErr) throw new Error(weeklyErr.message);

  const safeDaily = dailyRows ?? [];
  const safeWeekly = weeklyRows ?? [];

  // Today metrics
  const todayStat = safeDaily.find((d) => d.date === today);
  const todayPlanned = todayStat?.planned_count ?? 0;
  const todayCompleted = todayStat?.completed_count ?? 0;
  const todayRatio = computeCompletionRatio(todayCompleted, todayPlanned);

  // This week metrics (from weekly_stats)
  const thisWeekRow = safeWeekly.find((w) => w.week_start === currentWeekStart);
  const weekPlanned = thisWeekRow?.planned_count ?? 0;
  const weekCompleted = thisWeekRow?.completed_count ?? 0;
  const weekSuccessfulDays = thisWeekRow?.successful_days ?? 0;
  const weekRatio = computeCompletionRatio(weekCompleted, weekPlanned);
  const weekScore = computeWeeklyScore(weekSuccessfulDays, weekCompleted, weekPlanned);
  const weekConsistent = isConsistentWeek(weekSuccessfulDays);

  // This month metrics (summed from already-fetched daily_stats)
  let monthPlanned = 0;
  let monthCompleted = 0;
  let monthSuccessfulDays = 0;
  for (const d of safeDaily) {
    if (d.date.startsWith(monthPrefix)) {
      monthPlanned += d.planned_count;
      monthCompleted += d.completed_count;
      if (d.is_successful) monthSuccessfulDays += 1;
    }
  }
  const monthRatio = computeCompletionRatio(monthCompleted, monthPlanned);

  // Improvement level: this week vs average of the previous 4 weeks (with planned > 0)
  const prev4Starts = new Set([
    shiftDate(currentWeekStart, -7),
    shiftDate(currentWeekStart, -14),
    shiftDate(currentWeekStart, -21),
    shiftDate(currentWeekStart, -28),
  ]);
  const prev4Ratios = safeWeekly
    .filter((w) => prev4Starts.has(w.week_start) && w.planned_count > 0)
    .map((w) => Number(w.completion_ratio));

  const improvement = computeImprovementLevel(
    weekPlanned > 0 ? weekRatio : null,
    prev4Ratios
  );

  const trendWeeks = buildLast8WeeksSeries(currentWeekStart, safeWeekly);
  const heatmapWeeks = buildHeatmapWeeks(
    currentWeekStart,
    today,
    profile.target_pct,
    safeDaily,
    16
  );

  const ratioVsTarget = weekPlanned > 0 ? weekRatio - profile.target_pct : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="page-subtitle mt-0.5 text-xs">
          Week of {formatShortDate(currentWeekStart)}–{formatShortDate(currentWeekEnd)} ·{" "}
          {profile.timezone} · Target {profile.target_pct}%
        </p>
      </div>

      {/* Row 1: Completed vs Planned (Today, This week, This month) */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="card-surface rounded-2xl border p-4">
          <p className="text-xs font-medium text-[var(--fg-muted)]">Today</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {todayCompleted} / {todayPlanned}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)] tabular-nums">
            {todayPlanned === 0
              ? "No tasks planned"
              : `${todayRatio.toFixed(0)}% complete${todayStat?.is_successful ? " · Successful" : ""}`}
          </p>
        </div>

        <div className="card-surface rounded-2xl border p-4">
          <p className="text-xs font-medium text-[var(--fg-muted)]">This week</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {weekCompleted} / {weekPlanned}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)] tabular-nums">
            {weekPlanned === 0
              ? "No tasks planned"
              : `${weekRatio.toFixed(0)}% · ${weekSuccessfulDays}/5 successful days`}
          </p>
        </div>

        <div className="card-surface rounded-2xl border p-4">
          <p className="text-xs font-medium text-[var(--fg-muted)]">This month</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {monthCompleted} / {monthPlanned}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)] tabular-nums">
            {monthPlanned === 0
              ? "No tasks planned"
              : `${monthRatio.toFixed(0)}% · ${monthSuccessfulDays} successful day${monthSuccessfulDays === 1 ? "" : "s"}`}
          </p>
        </div>
      </section>

      {/* Row 2: Target Ratio, Improvement Level, Streaks */}
      <section className="grid gap-3 sm:grid-cols-3">
        {/* Completion vs target + Weekly score */}
        <div className="card-surface rounded-2xl border p-4">
          <p className="text-xs font-medium text-[var(--fg-muted)]">
            Week ratio vs {profile.target_pct}% target
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums">
              {weekPlanned > 0 ? `${weekRatio.toFixed(0)}%` : "—"}
            </span>
            {ratioVsTarget !== null && (
              <span
                className={`text-xs font-medium tabular-nums ${
                  ratioVsTarget >= 0
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {ratioVsTarget >= 0 ? "+" : ""}
                {ratioVsTarget.toFixed(1)} pts
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[var(--fg-muted)]">
            <span className="tabular-nums">Score: {weekScore.toFixed(1)} / 100</span>
            {weekConsistent && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                Consistent
              </span>
            )}
          </div>
        </div>

        {/* Improvement Level */}
        <div className="card-surface rounded-2xl border p-4">
          <p className="text-xs font-medium text-[var(--fg-muted)]">
            Improvement level
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            {improvement.level === "Improving" && (
              <ArrowUpRight className="h-5 w-5 text-emerald-500" />
            )}
            {improvement.level === "Steady" && (
              <ArrowRight className="h-5 w-5 text-sky-500" />
            )}
            {improvement.level === "Declining" && (
              <ArrowDownRight className="h-5 w-5 text-rose-500" />
            )}
            {improvement.level === "No baseline" && (
              <Minus className="h-5 w-5 text-[var(--fg-muted)]" />
            )}
            <span
              className={`text-xl font-semibold ${
                improvement.level === "Improving"
                  ? "text-emerald-700"
                  : improvement.level === "Steady"
                    ? "text-sky-700"
                    : improvement.level === "Declining"
                      ? "text-rose-700"
                      : "text-[var(--fg)]"
              }`}
            >
              {improvement.level}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--fg-muted)] tabular-nums">
            {improvement.delta !== null && improvement.baselineAvg !== null
              ? `${improvement.delta >= 0 ? "+" : ""}${improvement.delta.toFixed(1)} pts vs ${improvement.baselineAvg.toFixed(0)}% avg (${improvement.weeksUsed} wk${improvement.weeksUsed === 1 ? "" : "s"})`
              : "Needs activity this week + a prior week"}
          </p>
        </div>

        {/* Streaks */}
        <div className="card-surface rounded-2xl border p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--fg-muted)]">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            <span>Streaks</span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-3">
            <div>
              <p className="text-xl font-semibold tabular-nums">
                {profile.current_week_streak}w
              </p>
              <p className="text-[11px] text-[var(--fg-muted)] tabular-nums">
                Week · Best {profile.best_week_streak}w
              </p>
            </div>
            <div className="border-l border-[var(--border)] pl-3">
              <p className="text-xl font-semibold tabular-nums">
                {profile.current_day_streak}d
              </p>
              <p className="text-[11px] text-[var(--fg-muted)] tabular-nums">
                Day · Best {profile.best_day_streak}d
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: 8-week Trend Chart */}
      <WeeklyTrendChart weeks={trendWeeks} targetPct={profile.target_pct} />

      {/* Row 4: Activity Heatmap */}
      <ActivityHeatmap weeks={heatmapWeeks} />
    </div>
  );
}
