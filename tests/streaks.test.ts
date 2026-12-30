import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeDayStreaks, computeWeekStreaks } from "../src/lib/domain/streaks";

describe("computeWeekStreaks", () => {
  it("returns 0/0 when there are no consistent weeks", () => {
    assert.deepEqual(computeWeekStreaks([], "2026-12-21"), { current: 0, best: 0 });
  });

  it("counts consecutive consistent weeks and resets on gaps", () => {
    const weeks = [
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      // missed 2026-11-23
      "2026-11-30",
      "2026-12-07",
    ];
    assert.deepEqual(computeWeekStreaks(weeks, "2026-12-07"), { current: 2, best: 3 });
  });

  it("resets current streak to 0 if the latest closed week was missed", () => {
    const weeks = ["2026-11-02", "2026-11-09", "2026-11-16"];
    assert.deepEqual(computeWeekStreaks(weeks, "2026-11-23"), { current: 0, best: 3 });
  });

  it("keeps current streak intact and includes active week if already consistent", () => {
    const weeks = ["2026-12-14", "2026-12-21", "2026-12-28"];
    assert.deepEqual(computeWeekStreaks(weeks, "2026-12-21", "2026-12-28"), {
      current: 3,
      best: 3,
    });
  });

  it("handles unsorted and duplicate week starts safely", () => {
    const weeks = ["2026-12-21", "2026-12-07", "2026-12-14", "2026-12-14"];
    assert.deepEqual(computeWeekStreaks(weeks, "2026-12-21"), { current: 3, best: 3 });
  });

  it("supports long badge milestones (52 consecutive weeks)", () => {
    const start = Date.UTC(2026, 0, 5); // Monday 2026-01-05
    const weeks: string[] = [];
    for (let i = 0; i < 52; i++) {
      const dt = new Date(start + i * 7 * 86_400_000);
      weeks.push(dt.toISOString().slice(0, 10));
    }
    assert.deepEqual(computeWeekStreaks(weeks, weeks[51]), { current: 52, best: 52 });
  });
});

describe("computeDayStreaks", () => {
  it("returns 0/0 when there are no successful days", () => {
    assert.deepEqual(computeDayStreaks([], "2026-12-30"), { current: 0, best: 0 });
  });

  it("keeps streak active through yesterday when today is not yet complete", () => {
    const days = ["2026-12-27", "2026-12-28", "2026-12-29"];
    assert.deepEqual(computeDayStreaks(days, "2026-12-30"), { current: 3, best: 3 });
  });

  it("breaks current streak after a full missed day while preserving best", () => {
    const days = ["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"];
    assert.deepEqual(computeDayStreaks(days, "2026-12-30"), { current: 0, best: 4 });
  });

  it("handles year boundaries cleanly", () => {
    const days = ["2026-12-30", "2026-12-31", "2027-01-01"];
    assert.deepEqual(computeDayStreaks(days, "2027-01-01"), { current: 3, best: 3 });
  });
});
