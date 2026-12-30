import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSmartNotifications,
  getLocalHourInTimezone,
} from "../src/lib/domain/notifications";

describe("getLocalHourInTimezone", () => {
  it("computes local hour accurately in different timezones", () => {
    const instant = new Date("2026-12-30T14:30:00Z");
    assert.equal(getLocalHourInTimezone("UTC", instant), 14);
    assert.equal(getLocalHourInTimezone("Asia/Kolkata", instant), 20); // +5:30
    assert.equal(getLocalHourInTimezone("Invalid/Zone", instant), 14);
  });
});

describe("buildSmartNotifications", () => {
  it("reminds user to plan tasks when 0 tasks are planned", () => {
    const morning = buildSmartNotifications({
      today: "2026-12-30",
      weekStart: "2026-12-28",
      localHour: 9,
      targetPct: 80,
      todayPlanned: 0,
      todayCompleted: 0,
      weekSuccessfulDays: 0,
      currentWeekStreak: 0,
    });
    assert.equal(morning.length, 1);
    assert.equal(morning[0].category, "reminder");
    assert.equal(morning[0].id, "plan-none:2026-12-30");

    const evening = buildSmartNotifications({
      today: "2026-12-30",
      weekStart: "2026-12-28",
      localHour: 17,
      targetPct: 80,
      todayPlanned: 0,
      todayCompleted: 0,
      weekSuccessfulDays: 0,
      currentWeekStreak: 0,
    });
    assert.equal(evening[0].category, "warning");
  });

  it("prompts to add remaining tasks when only 1-2 are planned", () => {
    const items = buildSmartNotifications({
      today: "2026-12-30",
      weekStart: "2026-12-28",
      localHour: 10,
      targetPct: 80,
      todayPlanned: 2,
      todayCompleted: 2,
      weekSuccessfulDays: 0,
      currentWeekStreak: 0,
    });
    assert.equal(items.length, 1);
    assert.match(items[0].title, /Add 1 more task/);
  });

  it("escalates to evening target warning with exact task count needed", () => {
    const items = buildSmartNotifications({
      today: "2026-12-30",
      weekStart: "2026-12-28",
      localHour: 20, // 4h left
      targetPct: 80,
      todayPlanned: 5,
      todayCompleted: 2, // need 4 for 80% -> 2 more
      weekSuccessfulDays: 0,
      currentWeekStreak: 0,
    });
    assert.equal(items[0].category, "warning");
    assert.match(items[0].body, /Complete 2 more tasks/);
    assert.match(items[0].title, /4h left/);
  });

  it("adds motivation for successful day and 4/5 or 5/5 consistent week", () => {
    const items = buildSmartNotifications({
      today: "2026-12-30",
      weekStart: "2026-12-28",
      localHour: 15,
      targetPct: 80,
      todayPlanned: 5,
      todayCompleted: 4,
      weekSuccessfulDays: 4,
      currentWeekStreak: 3,
    });
    const titles = items.map((i) => i.title);
    assert.ok(titles.includes("Successful day locked in"));
    assert.ok(titles.includes("1 day from a consistent week"));
  });
});
