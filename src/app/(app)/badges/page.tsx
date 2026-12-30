import { redirect } from "next/navigation";
import { CheckCircle2, Lock } from "lucide-react";
import { getCurrentProfile, getServerAuth } from "@/lib/supabase/queries";
import {
  formatShortDate,
  getTodayInTimezone,
  getWeekStartMonday,
} from "@/lib/domain/dates";
import { BadgeIcon, getBadgeAccentClass } from "@/components/badges/badge-icon";

export const dynamic = "force-dynamic";

export default async function BadgesPage() {
  const { supabase, user } = await getServerAuth();
  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile) redirect("/onboarding");

  const today = getTodayInTimezone(profile.timezone);
  const currentWeekStart = getWeekStartMonday(today);

  const [
    { data: catalog, error: catalogErr },
    { data: earnedRows, error: earnedErr },
    { data: currentWeek },
  ] = await Promise.all([
    supabase
      .from("badges")
      .select("id, code, name, description, required_weeks, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("user_badges")
      .select("badge_id, achieved_week_start, earned_at")
      .eq("user_id", user.id),
    supabase
      .from("weekly_stats")
      .select("successful_days, is_consistent, is_finalized")
      .eq("user_id", user.id)
      .eq("week_start", currentWeekStart)
      .maybeSingle(),
  ]);

  if (catalogErr) throw new Error(catalogErr.message);
  if (earnedErr) throw new Error(earnedErr.message);

  const badges = catalog ?? [];
  const earnedByBadgeId = new Map((earnedRows ?? []).map((r) => [r.badge_id, r]));

  const currentStreak = profile.current_week_streak;
  const bestStreak = profile.best_week_streak;
  const earnedCount = earnedByBadgeId.size;

  // Next unearned badge (ordered by required_weeks ascending)
  const nextBadge = badges.find((b) => !earnedByBadgeId.has(b.id)) ?? null;
  const nextProgressPct = nextBadge
    ? Math.min(100, Math.round((currentStreak / nextBadge.required_weeks) * 100))
    : 100;

  const thisWeekQualifies =
    Boolean(currentWeek?.is_consistent) && !currentWeek?.is_finalized;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title text-2xl font-semibold tracking-tight">Badges</h1>
        <p className="page-subtitle mt-0.5 text-xs">
          Awarded permanently for consecutive consistent weeks (5+ successful days, Mon–Sun).
        </p>
      </div>

      {/* Progress toward next badge */}
      <section className="card-surface rounded-2xl border p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--fg-muted)]">
              {nextBadge ? "Next milestone" : "All milestones earned"}
            </p>
            <h2 className="text-lg font-semibold">
              {nextBadge
                ? `${nextBadge.name} · ${nextBadge.required_weeks} week${nextBadge.required_weeks === 1 ? "" : "s"}`
                : "Iron Year achieved"}
            </h2>
            <p className="text-xs text-[var(--fg-muted)] tabular-nums">
              {earnedCount} of {badges.length} badges earned · Current streak:{" "}
              <span className="font-semibold text-[var(--fg)]">{currentStreak}w</span> · Best:{" "}
              <span className="font-semibold text-[var(--fg)]">{bestStreak}w</span>
            </p>
          </div>

          {nextBadge && (
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl ${getBadgeAccentClass(
                nextBadge.code,
                false
              )}`}
            >
              <BadgeIcon code={nextBadge.code} className="h-6 w-6" />
            </div>
          )}
        </div>

        {nextBadge && (
          <div className="mt-4 space-y-1.5">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${nextProgressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)] tabular-nums">
              <span>
                {currentStreak} / {nextBadge.required_weeks} consecutive consistent weeks
              </span>
              <span>
                {Math.max(0, nextBadge.required_weeks - currentStreak)} week
                {nextBadge.required_weeks - currentStreak === 1 ? "" : "s"} to go
              </span>
            </div>
          </div>
        )}

        {thisWeekQualifies && (
          <p className="mt-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs text-emerald-800">
            This week already has {currentWeek?.successful_days} successful days! Streaks and
            badges finalize after the week closes in all timezones (Monday 12:00 UTC).
          </p>
        )}
      </section>

      {/* Badge grid */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {badges.map((badge) => {
          const earned = earnedByBadgeId.get(badge.id);
          const isEarned = Boolean(earned);

          return (
            <article
              key={badge.id}
              className={`card-surface flex flex-col rounded-2xl border p-4 transition ${
                isEarned ? "ring-1 ring-[var(--accent)]/40" : "opacity-90"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${getBadgeAccentClass(
                    badge.code,
                    isEarned
                  )}`}
                >
                  <BadgeIcon code={badge.code} className="h-5 w-5" />
                </div>

                {isEarned ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Earned
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)]">
                    <Lock className="h-3 w-3" />
                    {badge.required_weeks}w
                  </span>
                )}
              </div>

              <h3 className="mt-3 text-sm font-semibold">{badge.name}</h3>
              <p className="mt-1 flex-1 text-xs leading-relaxed text-[var(--fg-muted)]">
                {badge.description}
              </p>

              <div className="mt-3 border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--fg-muted)]">
                {isEarned && earned ? (
                  <span>Permanent · Earned week of {formatShortDate(earned.achieved_week_start)}</span>
                ) : (
                  <span className="tabular-nums">
                    Requires {badge.required_weeks} consecutive week
                    {badge.required_weeks === 1 ? "" : "s"}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
