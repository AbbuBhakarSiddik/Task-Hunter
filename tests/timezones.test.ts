import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getTodayInTimezone,
  getWeekStartMonday,
  isValidDateString,
  shiftDate,
} from "../src/lib/domain/dates";

describe("getTodayInTimezone", () => {
  it("computes different calendar dates for the same instant across timezones", () => {
    // 2026-12-30 20:00 UTC -> already Dec 31 in IST (+5:30) and Kiritimati (+14), still Dec 30 in UTC-12
    const instant = new Date("2026-12-30T20:00:00Z");
    assert.equal(getTodayInTimezone("UTC", instant), "2026-12-30");
    assert.equal(getTodayInTimezone("Etc/GMT+12", instant), "2026-12-30");
    assert.equal(getTodayInTimezone("Asia/Kolkata", instant), "2026-12-31");
    assert.equal(getTodayInTimezone("Pacific/Kiritimati", instant), "2026-12-31");
  });

  it("confirms global week close at Monday 12:00 UTC (after UTC-12 finishes Sunday)", () => {
    // Week 2026-12-21..2026-12-27 ends in UTC-12 at 2026-12-28T12:00:00Z
    const oneSecondBefore = new Date("2026-12-28T11:59:59Z");
    const exactClose = new Date("2026-12-28T12:00:00Z");
    assert.equal(getTodayInTimezone("Etc/GMT+12", oneSecondBefore), "2026-12-27"); // still Sunday
    assert.equal(getTodayInTimezone("Etc/GMT+12", exactClose), "2026-12-28"); // now Monday
  });

  it("falls back safely to UTC for invalid timezone strings", () => {
    const instant = new Date("2026-12-30T10:00:00Z");
    assert.equal(getTodayInTimezone("Invalid/Zone", instant), "2026-12-30");
  });
});

describe("getWeekStartMonday", () => {
  it("maps Monday to itself and Sunday to the previous Monday", () => {
    assert.equal(getWeekStartMonday("2026-12-28"), "2026-12-28"); // Monday
    assert.equal(getWeekStartMonday("2026-12-30"), "2026-12-28"); // Wednesday
    assert.equal(getWeekStartMonday("2026-12-27"), "2026-12-21"); // Sunday
  });

  it("crosses year boundaries accurately", () => {
    assert.equal(getWeekStartMonday("2027-01-01"), "2026-12-28"); // Friday
    assert.equal(getWeekStartMonday("2027-01-03"), "2026-12-28"); // Sunday
    assert.equal(getWeekStartMonday("2027-01-04"), "2027-01-04"); // Monday
  });
});

describe("shiftDate", () => {
  it("handles leap years and non-leap years", () => {
    assert.equal(shiftDate("2024-02-28", 1), "2024-02-29");
    assert.equal(shiftDate("2024-02-29", 1), "2024-03-01");
    assert.equal(shiftDate("2026-02-28", 1), "2026-03-01");
    assert.equal(shiftDate("2027-01-01", -1), "2026-12-31");
  });

  it("stays exact across DST transition dates", () => {
    assert.equal(shiftDate("2026-03-08", 1), "2026-03-09");
    assert.equal(shiftDate("2026-11-01", 1), "2026-11-02");
    assert.equal(shiftDate("2026-11-01", -7), "2026-10-25");
  });
});

describe("isValidDateString", () => {
  it("accepts real calendar dates and rejects invalid formats/overflow", () => {
    assert.equal(isValidDateString("2024-02-29"), true);
    assert.equal(isValidDateString("2026-12-30"), true);
    assert.equal(isValidDateString("2026-02-29"), false);
    assert.equal(isValidDateString("2026-02-31"), false);
    assert.equal(isValidDateString("2026-13-01"), false);
    assert.equal(isValidDateString("2026-1-5"), false);
    assert.equal(isValidDateString(""), false);
  });
});
