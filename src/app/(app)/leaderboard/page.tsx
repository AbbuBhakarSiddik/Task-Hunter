import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Lock,
  Trophy,
} from "lucide-react";
import { getCurrentProfile, getServerAuth } from "@/lib/supabase/queries";
import {
  formatShortDate,
  getTodayInTimezone,
  getWeekStartMonday,
  isValidDateString,
  shiftDate,
} from "@/lib/domain/dates";
import { formatTopPercent } from "@/lib/domain/scoring";
import { BadgeIcon, getBadgeAccentClass } from "@/components/badges/badge-icon";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; page?: string }>;
}) {
  const { supabase, user } = await getServerAuth();
  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile) redirect("/onboarding");

  const today = getTodayInTimezone(profile.timezone);
  const currentWeekStart = getWeekStartMonday(today);

  const params = await searchParams;
  const rawWeek = params.week;
  const selectedWeek =
    rawWeek && isValidDateString(rawWeek)
      ? (() => {
          const monday = getWeekStartMonday(rawWeek);
          return monday <= currentWeekStart ? monday : currentWeekStart;
        })()
      : currentWeekStart;

  const selectedWeekEnd = shiftDate(selectedWeek, 6);
  const prevWeek = shiftDate(selectedWeek, -7);
  const nextWeek = shiftDate(selectedWeek, 7);
  const isCurrentWeek = selectedWeek === currentWeekStart;

  const parsedPage = Number.parseInt(params.page ?? "1", 10);
  const currentPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  // Query public view (opted-in users only, zero task text) + caller's own standing RPC
  const [
    { data: rows, count, error: viewErr },
    { data: standingRows, error: standingErr },
  ] = await Promise.all([
    supabase
      .from("weekly_leaderboard_view")
      .select(
        "week_start, rank, display_name, score, successful_days, streak, top_badge_code, top_badge_name, is_finalized, is_current_user, active_user_count, percentile",
        { count: "exact" }
      )
      .eq("week_start", selectedWeek)
      .order("rank", { ascending: true })
      .order("display_name", { ascending: true })
      .range(from, to),
    supabase.rpc("get_my_week_standing", {
      p_week_start: selectedWeek,
    }),
  ]);

  if (viewErr) throw new Error(viewErr.message);
  if (standingErr) throw new Error(standingErr.message);

  const entries = rows ?? [];
  const totalOptedIn = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalOptedIn / PAGE_SIZE));
  const standing = standingRows?.[0] ?? null;

  const activeUserCount =
    standing?.active_user_count ?? entries[0]?.active_user_count ?? 0;
  const isFinalized = Boolean(
    standing?.is_finalized || entries.some((e) => e.is_finalized)
  );
  const myTopPercent = formatTopPercent(
    standing && standing.active_user_count >= 20 ? standing.percentile : null
  );

  // Determine whether the selected week has globally closed (Monday 12:00 UTC)
  const globalCloseUtc = Date.parse(`${shiftDate(selectedWeek, 7)}T12:00:00Z`);
  const isGloballyClosed = Date.now() >= globalCloseUtc;

  const buildPageHref = (page: number) => {
    const query = new URLSearchParams();
    if (!isCurrentWeek) query.set("week", selectedWeek);
    if (page > 1) query.set("page", String(page));
    const qs = query.toString();
    return qs ? `/leaderboard?${qs}` : "/leaderboard";
  };

  return (
    <div className="space-y-5">
      {/* Header & Week Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="page-title text-2xl font-semibold tracking-tight">Leaderboard</h1>
            {isFinalized ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-200">
                <Lock className="h-3 w-3" />
                Finalized
              </span>
            ) : isGloballyClosed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-200">
                <Clock className="h-3 w-3" />
                Pending close
              </span>
            ) : (
              <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-fg)] shadow-sm">
                Live
              </span>
            )}
          </div>
          <p className="page-subtitle mt-0.5 text-xs">
            Opted-in users only · Monday–Sunday · Never displays task text
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href={`/leaderboard?week=${prevWeek}`}
            aria-label="Previous week"
            className="control-surface inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--fg-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>

          <div className="control-surface min-w-[168px] rounded-lg border px-3 py-2 text-center text-xs font-medium sm:text-sm">
            {formatShortDate(selectedWeek)} – {formatShortDate(selectedWeekEnd)}
          </div>

          {isCurrentWeek ? (
            <span
              aria-disabled="true"
              className="control-surface inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--fg-muted)] opacity-50"
            >
              <ChevronRight className="h-4 w-4" />
            </span>
          ) : (
            <Link
              href={nextWeek === currentWeekStart ? "/leaderboard" : `/leaderboard?week=${nextWeek}`}
              aria-label="Next week"
              className="control-surface inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--fg-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Pinned Current User Standing Card */}
      <section className="card-surface rounded-2xl border p-4 ring-1 ring-[var(--accent)]/35 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                Your standing
              </span>
              {standing && !standing.leaderboard_opt_in && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)]">
                  <EyeOff className="h-3 w-3" />
                  Private
                </span>
              )}
              {myTopPercent && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  {myTopPercent}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-2xl font-semibold tabular-nums">
                {standing?.leaderboard_opt_in
                  ? standing.rank !== null
                    ? `#${standing.rank}`
                    : "Unranked"
                  : "Hidden"}
              </span>
              <span className="text-sm font-medium">
                {standing?.display_name ?? profile.display_name}
              </span>
              <span className="text-xs text-[var(--fg-muted)] tabular-nums">
                Score {Number(standing?.score ?? 0).toFixed(1)} ·{" "}
                {standing?.successful_days ?? 0}/5 successful days ·{" "}
                {standing?.streak ?? 0}w streak
              </span>
            </div>
          </div>

          {standing?.top_badge_code && standing.top_badge_name ? (
            <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-muted)] px-3 py-2">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg ${getBadgeAccentClass(
                  standing.top_badge_code,
                  true
                )}`}
              >
                <BadgeIcon code={standing.top_badge_code} className="h-4 w-4" />
              </span>
              <span className="text-xs font-medium">{standing.top_badge_name}</span>
            </div>
          ) : null}
        </div>

        {/* Privacy / Opt-in & Percentile honesty footer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--fg-muted)]">
          <span>
            {activeUserCount >= 20
              ? `Percentiles based on ${activeUserCount} active users this week.`
              : `Top % hidden until at least 20 active users this week (${activeUserCount} active so far).`}
          </span>

          {standing && !standing.leaderboard_opt_in && (
            <Link
              href="/settings"
              className="font-medium text-[var(--accent)] hover:underline"
            >
              Opt in from Settings →
            </Link>
          )}
        </div>
      </section>

      {/* Leaderboard Table / Empty State */}
      {entries.length === 0 ? (
        <section className="card-surface rounded-2xl border border-dashed px-6 py-12 text-center">
          <Trophy className="mx-auto mb-3 h-8 w-8 text-[var(--fg-muted)]/60" />
          <p className="text-sm font-medium">
            {currentPage > 1
              ? "No entries on this page"
              : "No opted-in rankings for this week yet"}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {currentPage > 1
              ? "Go back to page 1 to view the leaderboard."
              : "Complete tasks and opt in via Settings to appear here."}
          </p>
          {currentPage > 1 ? (
            <Link
              href={buildPageHref(1)}
              className="mt-4 inline-block rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Back to page 1
            </Link>
          ) : (
            !profile.leaderboard_opt_in && (
              <Link
                href="/settings"
                className="mt-4 inline-block rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                Enable leaderboard in Settings
              </Link>
            )
          )}
        </section>
      ) : (
        <section className="card-surface overflow-hidden rounded-2xl border">
          {/* Desktop / Tablet table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)]/70 text-xs font-medium text-[var(--fg-muted)]">
                <tr>
                  <th className="w-20 px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="w-28 px-4 py-3 text-right">Score</th>
                  <th className="w-24 px-4 py-3 text-right">Streak</th>
                  <th className="w-48 px-4 py-3">Top badge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {entries.map((row, idx) => (
                  <tr
                    key={`${row.rank}-${row.display_name}-${idx}`}
                    className={
                      row.is_current_user
                        ? "bg-[var(--accent)]/10 font-medium"
                        : "hover:bg-[var(--surface-muted)]/40"
                    }
                  >
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      #{row.rank}
                    </td>
                    <td className="px-4 py-3">
                      <span className="truncate">{row.display_name}</span>
                      {row.is_current_user && (
                        <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-fg)]">
                          You
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="font-semibold">
                        {Number(row.score).toFixed(1)}
                      </span>
                      <span className="ml-1.5 text-xs text-[var(--fg-muted)]">
                        ({row.successful_days}d)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.streak}w
                    </td>
                    <td className="px-4 py-3">
                      {row.top_badge_code && row.top_badge_name ? (
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-md ${getBadgeAccentClass(
                              row.top_badge_code,
                              true
                            )}`}
                          >
                            <BadgeIcon
                              code={row.top_badge_code}
                              className="h-3.5 w-3.5"
                            />
                          </span>
                          <span className="truncate">{row.top_badge_name}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--fg-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <ul className="divide-y divide-[var(--border)] sm:hidden">
            {entries.map((row, idx) => (
              <li
                key={`m-${row.rank}-${row.display_name}-${idx}`}
                className={`flex items-center gap-3 px-4 py-3 ${
                  row.is_current_user ? "bg-[var(--accent)]/10" : ""
                }`}
              >
                <span className="w-9 shrink-0 text-sm font-semibold tabular-nums">
                  #{row.rank}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">
                      {row.display_name}
                    </span>
                    {row.is_current_user && (
                      <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-fg)]">
                        You
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--fg-muted)] tabular-nums">
                    <span>{row.successful_days} successful d</span>
                    <span>·</span>
                    <span>{row.streak}w streak</span>
                    {row.top_badge_name && (
                      <>
                        <span>·</span>
                        <span className="truncate">{row.top_badge_name}</span>
                      </>
                    )}
                  </div>
                </div>

                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {Number(row.score).toFixed(1)}
                </span>
              </li>
            ))}
          </ul>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3 text-xs">
              <span className="text-[var(--fg-muted)] tabular-nums">
                Page {currentPage} of {totalPages} · {totalOptedIn} opted-in
              </span>
              <div className="flex items-center gap-2">
                {currentPage > 1 ? (
                  <Link
                    href={buildPageHref(currentPage - 1)}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium hover:bg-[var(--surface-muted)]"
                  >
                    Previous
                  </Link>
                ) : (
                  <span className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[var(--fg-muted)] opacity-50">
                    Previous
                  </span>
                )}
                {currentPage < totalPages ? (
                  <Link
                    href={buildPageHref(currentPage + 1)}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium hover:bg-[var(--surface-muted)]"
                  >
                    Next
                  </Link>
                ) : (
                  <span className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[var(--fg-muted)] opacity-50">
                    Next
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
