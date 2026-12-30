import { shiftDate } from "./dates";

export interface StreakSummary {
  current: number;
  best: number;
}

/**
 * Computes consecutive consistent-week streaks from a list of consistent week_start Mondays.
 * Current streak stays intact if the latest closed week OR the active week is consistent.
 */
export function computeWeekStreaks(
  consistentWeekStarts: string[],
  latestClosedWeekStart: string,
  currentWeekStart?: string
): StreakSummary {
  const set = new Set(consistentWeekStarts);
  if (set.size === 0) return { current: 0, best: 0 };

  const sorted = Array.from(set).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;

  for (const ws of sorted) {
    if (prev && shiftDate(prev, 7) === ws) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = ws;
  }

  let anchor: string | null = null;
  if (currentWeekStart && set.has(currentWeekStart)) {
    anchor = currentWeekStart;
  } else if (set.has(latestClosedWeekStart)) {
    anchor = latestClosedWeekStart;
  }

  let current = 0;
  while (anchor && set.has(anchor)) {
    current += 1;
    anchor = shiftDate(anchor, -7);
  }

  return { current, best };
}

/**
 * Computes consecutive successful-day streaks from YYYY-MM-DD dates.
 * Current streak stays intact through yesterday if today isn't yet marked successful.
 */
export function computeDayStreaks(
  successfulDates: string[],
  today: string
): StreakSummary {
  const set = new Set(successfulDates);
  if (set.size === 0) return { current: 0, best: 0 };

  const sorted = Array.from(set).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;

  for (const d of sorted) {
    if (prev && shiftDate(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }

  let anchor: string | null = set.has(today)
    ? today
    : set.has(shiftDate(today, -1))
      ? shiftDate(today, -1)
      : null;

  let current = 0;
  while (anchor && set.has(anchor)) {
    current += 1;
    anchor = shiftDate(anchor, -1);
  }

  return { current, best };
}
