import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildHeatmapWeeks,
  buildLast8WeeksSeries,
  computeCompletionRatio,
  computeImprovementLevel,
  computePercentile,
  computeWeeklyScore,
  formatTopPercent,
  isConsistentWeek,
  isSuccessfulDay,
} from "../src/lib/domain/scoring";

describe("isSuccessfulDay", () => {
  it("requires at least 3 planned tasks even at 100% completion", () => {
    assert.equal(isSuccessfulDay(0, 0, 80), false);
    assert.equal(isSuccessfulDay(1, 1, 80), false);
    assert.equal(isSuccessfulDay(2, 2, 80), false);
    assert.equal(isSuccessfulDay(3, 3, 80), true);
  });

  it("checks completion ratio with exact integer math", () => {
    assert.equal(isSuccessfulDay(5, 4, 80), true);
    assert.equal(isSuccessfulDay(4, 3, 80), false); // 75% < 80%
    assert.equal(isSuccessfulDay(9, 7, 78), false); // 77.77% < 78%
    assert.equal(isSuccessfulDay(6, 5, 83), true); // 83.33% >= 83%
    assert.equal(isSuccessfulDay(5, 3, 60), true);
    assert.equal(isSuccessfulDay(3, 2, 100), false);
    assert.equal(isSuccessfulDay(3, 3, 100), true);
  });
});

describe("isConsistentWeek", () => {
  it("requires at least 5 successful days", () => {
    assert.equal(isConsistentWeek(0), false);
    assert.equal(isConsistentWeek(4), false);
    assert.equal(isConsistentWeek(5), true);
    assert.equal(isConsistentWeek(7), true);
  });
});

describe("computeCompletionRatio", () => {
  it("returns 0 when nothing is planned and clamps overflow", () => {
    assert.equal(computeCompletionRatio(0, 0), 0);
    assert.equal(computeCompletionRatio(5, 0), 0);
    assert.equal(computeCompletionRatio(3, 4), 75);
    assert.equal(computeCompletionRatio(10, 4), 100);
    assert.equal(computeCompletionRatio(2, 3), 66.67);
  });
});

describe("computeWeeklyScore", () => {
  it("returns 0 when nothing was planned", () => {
    assert.equal(computeWeeklyScore(0, 0, 0), 0);
    assert.equal(computeWeeklyScore(5, 0, 0), 0);
  });

  it("applies 60 * min(successfulDays, 5) / 5 + 40 * (completed / planned)", () => {
    assert.equal(computeWeeklyScore(5, 25, 25), 100);
    assert.equal(computeWeeklyScore(7, 35, 35), 100); // capped at 5 successful days
    assert.equal(computeWeeklyScore(0, 5, 10), 20);
    assert.equal(computeWeeklyScore(3, 10, 10), 76); // 36 + 40
    assert.equal(computeWeeklyScore(4, 16, 20), 80); // 48 + 32
    assert.equal(computeWeeklyScore(5, 18, 20), 96); // 60 + 36
    assert.equal(computeWeeklyScore(2, 7, 9), 55.11); // 24 + 31.111...
  });
});

describe("computeImprovementLevel", () => {
  it("returns No baseline when missing current or prior weeks", () => {
    assert.equal(computeImprovementLevel(null, [80, 80]).level, "No baseline");
    assert.equal(computeImprovementLevel(80, []).level, "No baseline");
  });

  it("classifies Improving (> +5), Steady (within ±5), and Declining (< -5)", () => {
    assert.equal(computeImprovementLevel(85.01, [80, 80, 80, 80]).level, "Improving");
    assert.equal(computeImprovementLevel(85, [80, 80, 80, 80]).level, "Steady");
    assert.equal(computeImprovementLevel(80, [80, 80, 80, 80]).level, "Steady");
    assert.equal(computeImprovementLevel(75, [80, 80, 80, 80]).level, "Steady");
    assert.equal(computeImprovementLevel(74.99, [80, 80, 80, 80]).level, "Declining");
  });

  it("uses at most 4 prior weeks in the baseline average", () => {
    const res = computeImprovementLevel(90, [80, 80, 80, 80, 0]);
    assert.equal(res.weeksUsed, 4);
    assert.equal(res.baselineAvg, 80);
    assert.equal(res.delta, 10);
    assert.equal(res.level, "Improving");
  });
});

describe("computePercentile & formatTopPercent", () => {
  it("hides percentile until there are at least 20 active users", () => {
    assert.equal(computePercentile([], 100), null);
    assert.equal(computePercentile([50], 50), null);
    const nineteen = Array.from({ length: 19 }, (_, i) => i * 5);
    assert.equal(computePercentile(nineteen, 90), null);
    assert.equal(formatTopPercent(null), null);
  });

  it("computes exact lower/(n-1)*100 for 20+ active users including ties", () => {
    const scores = Array.from({ length: 20 }, (_, i) => (i + 1) * 5); // 5..100
    assert.equal(computePercentile(scores, 100), 100); // 19 / 19
    assert.equal(computePercentile(scores, 5), 0); // 0 / 19
    assert.equal(computePercentile(scores, 55), 52.63); // 10 / 19

    // Tie at top: both 100s have 18 users strictly lower
    const tied = [...scores.slice(0, 19), 95];
    assert.equal(computePercentile(tied, 95), 94.74); // 18 / 19

    assert.equal(formatTopPercent(100), "Top 1%");
    assert.equal(formatTopPercent(94.74), "Top 6%");
    assert.equal(formatTopPercent(0), "Top 100%");
  });
});

describe("buildLast8WeeksSeries & buildHeatmapWeeks", () => {
  it("always produces 8 contiguous weeks with missing weeks filled as zero", () => {
    const series = buildLast8WeeksSeries("2026-12-28", [
      {
        week_start: "2026-12-28",
        planned_count: 10,
        completed_count: 9,
        successful_days: 2,
        completion_ratio: 90,
        score: 60,
        is_consistent: false,
      },
    ]);
    assert.equal(series.length, 8);
    assert.equal(series[0].weekStart, "2026-11-09");
    assert.equal(series[7].weekStart, "2026-12-28");
    assert.equal(series[7].isCurrent, true);
    assert.equal(series[7].hasData, true);
    assert.equal(series[0].hasData, false);
    assert.equal(series[0].score, 0);
  });

  it("builds a 16x7 heatmap aligned Monday–Sunday with future flags", () => {
    const weeks = buildHeatmapWeeks("2026-12-28", "2026-12-30", 80, []);
    assert.equal(weeks.length, 16);
    for (const w of weeks) assert.equal(w.length, 7);
    const currentWeek = weeks[15];
    assert.equal(currentWeek[0].date, "2026-12-28"); // Monday
    assert.equal(currentWeek[2].date, "2026-12-30"); // Today (Wednesday)
    assert.equal(currentWeek[2].isToday, true);
    assert.equal(currentWeek[2].isFuture, false);
    assert.equal(currentWeek[3].isFuture, true); // Thursday
    assert.equal(currentWeek[6].date, "2027-01-03"); // Sunday
  });
});
