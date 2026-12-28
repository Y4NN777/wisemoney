import { describe, expect, it } from "vitest";
import { ACTIVITY_PRESETS, getActivityPresetBounds, isActivityPreset, monthRange, stepMonth } from "./dateRanges.ts";

describe("activity presets", () => {
  const now = new Date(2026, 8, 24, 15, 30).getTime();

  it("bounds day, month and all relative to now", () => {
    expect(getActivityPresetBounds("day", now)).toEqual({ start: new Date(2026, 8, 24).getTime(), end: now });
    expect(getActivityPresetBounds("month", now)).toEqual({ start: new Date(2026, 8, 1).getTime(), end: now });
    expect(getActivityPresetBounds("all", now)).toEqual({ start: 0, end: now });
  });

  it("keeps the week window inside the last seven days", () => {
    const week = getActivityPresetBounds("week", now);
    expect(week.end).toBe(now);
    expect(now - week.start).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("recognises only the four presets", () => {
    for (const preset of ACTIVITY_PRESETS) expect(isActivityPreset(preset)).toBe(true);
    expect(isActivityPreset("year")).toBe(false);
    expect(isActivityPreset(undefined)).toBe(false);
  });
});

describe("monthRange", () => {
  it("covers a past month whole, and the current one up to now", () => {
    const now = new Date(2026, 11, 28, 9).getTime();
    expect(monthRange({ year: 2026, month: 11 }, now)).toEqual({ start: new Date(2026, 10, 1).getTime(), end: new Date(2026, 11, 1).getTime() - 1 });
    expect(monthRange({ year: 2026, month: 12 }, now)).toEqual({ start: new Date(2026, 11, 1).getTime(), end: now });
  });

  it("stays valid when the month turned after the state was read", () => {
    const lastRead = new Date(2026, 11, 31, 23, 50).getTime();
    const start = new Date(2027, 0, 1).getTime();
    expect(monthRange({ year: 2027, month: 1 }, lastRead)).toEqual({ start, end: start });
  });

  it("steps over the new year both ways", () => {
    expect(stepMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(stepMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });
});
