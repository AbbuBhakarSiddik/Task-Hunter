import { shiftDate } from "./dates";
import type { DailyStat, WeeklyStat } from "../types/database";

export type ImprovementLabel = "Improving" | "Steady" | "Declining" | "No baseline";

export interface ImprovementResult {
  level: ImprovementLabel;
  delta: number | null;
  baselineAvg: number | null;
  weeksUsed: number;
}

export interface WeekTrendPoint {
  weekStart: string;
  planned: number;
  completed: number;
  successfulDays: number;
  completionRatio: number;
  score: number;
  isConsistent: boolean;
  isCurrent: boolean;
  hasData: boolean;
}

export interface HeatmapDay {
  date: string;
  planned: number;
  completed: number;
  ratio: number;
  targetPct: number;
  isSuccessful: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Completion percentage 0..100 (0 when nothing planned).
 */
export function computeCompletionRatio(completed: number, planned: number): number {
  if (planned <= 0) return 0;
  const clamped = Math.min(Math.max(completed, 0), planned);
  return round2((clamped / planned) * 100);
}

/**
 * Successful day rule: >= 3 tasks planned AND completion >= targetPct.
 * Uses exact integer multiplication to avoid floating-point rounding bugs.
 */
export function isSuccessfulDay(
  planned: number,
  completed: number,
  targetPct: number
): boolean {
  return planned >= 3 && completed * 100 >= planned * targetPct;
}

/**
 * Consistent week rule: >= 5 successful days in a Monday–Sunday week.
 */
export function isConsistentWeek(successfulDays: number): boolean {
  return successfulDays >= 5;
}

/**
 * Weekly score (0–100):
 * 60 * min(successfulDays, 5) / 5 + 40 * (completed / planned)
 * Returns 0 when nothing was planned.
 */
export function computeWeeklyScore(
  successfulDays: number,
  completed: number,
  planned: number
): number {
  if (planned <= 0) return 0;
  const sDays = Math.min(Math.max(successfulDays, 0), 5);
  const clampedCompleted = Math.min(Math.max(completed, 0), planned);
  const raw = (60 * sDays) / 5 + (40 * clampedCompleted) / planned;
  return round2(raw);
}

/**
 * Percentile formula (real active users only):
 * users_with_lower_score / (active_users - 1) * 100
 * Returns null if active_users < 20.
 */
export function computePercentile(scores: number[], myScore: number): number | null {
  if (scores.length < 20) return null;
  const lowerCount = scores.filter((s) => s < myScore).length;
  return round2((lowerCount / (scores.length - 1)) * 100);
}

/**
 * Display helper for "Top X%" badge from a 0..100 percentile.
 * Returns null when percentile is null (< 20 active users).
 */
export function formatTopPercent(percentile: number | null): string | null {
  if (percentile === null) return null;
  const top = Math.max(1, Math.min(100, Math.ceil(100 - percentile)));
  return `Top ${top}%`;
}

/**
 * Improvement level:
 * this week's completion ratio minus average of the previous 4 weeks' ratios.
 * - Improving: > +5 points
 * - Steady: within ±5 points (inclusive)
 * - Declining: < -5 points
 */
export function computeImprovementLevel(
  thisWeekRatio: number | null,
  previousFourWeekRatios: number[]
): ImprovementResult {
  if (thisWeekRatio === null || previousFourWeekRatios.length === 0) {
    return {
      level: "No baseline",
      delta: null,
      baselineAvg: null,
      weeksUsed: 0,
    };
  }

  const slice = previousFourWeekRatios.slice(0, 4);
  const sum = slice.reduce((acc, v) => acc + v, 0);
  const baselineAvg = round2(sum / slice.length);
  const delta = round2(thisWeekRatio - baselineAvg);

  let level: ImprovementLabel = "Steady";
  if (delta > 5) {
    level = "Improving";
  } else if (delta < -5) {
    level = "Declining";
  }

  return {
    level,
    delta,
    baselineAvg,
    weeksUsed: slice.length,
  };
}

/**
 * Builds 8 contiguous Monday–Sunday week buckets ending with currentWeekStart.
 */
export function buildLast8WeeksSeries(
  currentWeekStart: string,
  rows: Pick<
    WeeklyStat,
    | "week_start"
    | "planned_count"
    | "completed_count"
    | "successful_days"
    | "completion_ratio"
    | "score"
    | "is_consistent"
  >[]
): WeekTrendPoint[] {
  const byWeek = new Map(rows.map((r) => [r.week_start, r]));
  const result: WeekTrendPoint[] = [];

  for (let i = 7; i >= 0; i--) {
    const weekStart = shiftDate(currentWeekStart, -i * 7);
    const row = byWeek.get(weekStart);
    result.push({
      weekStart,
      planned: row?.planned_count ?? 0,
      completed: row?.completed_count ?? 0,
      successfulDays: row?.successful_days ?? 0,
      completionRatio: Number(row?.completion_ratio ?? 0),
      score: Number(row?.score ?? 0),
      isConsistent: row?.is_consistent ?? false,
      isCurrent: i === 0,
      hasData: (row?.planned_count ?? 0) > 0,
    });
  }

  return result;
}

/**
 * Builds a Monday–Sunday aligned activity grid covering numWeeks ending on
 * the current week's Sunday (days after today are marked isFuture).
 */
export function buildHeatmapWeeks(
  currentWeekStart: string,
  today: string,
  defaultTargetPct: number,
  rows: Pick<
    DailyStat,
    "date" | "planned_count" | "completed_count" | "completion_ratio" | "target_pct" | "is_successful"
  >[],
  numWeeks = 16
): HeatmapDay[][] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const startMonday = shiftDate(currentWeekStart, -(numWeeks - 1) * 7);
  const weeks: HeatmapDay[][] = [];

  for (let w = 0; w < numWeeks; w++) {
    const weekDays: HeatmapDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = shiftDate(startMonday, w * 7 + d);
      const row = byDate.get(date);
      weekDays.push({
        date,
        planned: row?.planned_count ?? 0,
        completed: row?.completed_count ?? 0,
        ratio: Number(row?.completion_ratio ?? 0),
        targetPct: row?.target_pct ?? defaultTargetPct,
        isSuccessful: row?.is_successful ?? false,
        isToday: date === today,
        isFuture: date > today,
      });
    }
    weeks.push(weekDays);
  }

  return weeks;
}
