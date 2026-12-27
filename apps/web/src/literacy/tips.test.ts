import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hideTipToday, isTipHidden, LITERACY_TIPS, tipById, tipOfTheDay } from "./tips.ts";

const FOLDER = new URL("../../content/literacy/", import.meta.url);
const lessons = new Map(readdirSync(FOLDER).filter((name) => name.startsWith("area-")).flatMap((name) => {
  const area = JSON.parse(readFileSync(new URL(name, FOLDER), "utf8")) as { lessons: { id: string; sources: string[] }[] };
  return area.lessons.map((lesson) => [lesson.id, lesson.sources] as const);
}));

const DAY = 86_400_000;
const START = new Date(2026, 11, 1, 12).getTime();
const days = (count: number) => Array.from({ length: count }, (_, index) => new Date(START + index * DAY));
const calm = { goals: [{}], debtCredits: [], budgetProgress: {} } as unknown as Parameters<typeof tipOfTheDay>[0];
const inDebt = { ...calm, debtCredits: [{ kind: "debt", status: "pending" }] } as unknown as typeof calm;
const overBudget = { ...calm, budgetProgress: { food: { percentage: 120 } } } as unknown as typeof calm;

describe("tips of the day", () => {
  it("come from a lesson and one of its sources", () => {
    for (const tip of LITERACY_TIPS) expect(lessons.get(tip.id), tip.id).toContain(tip.source);
  });

  it("change every day and go through every general tip", () => {
    const general = LITERACY_TIPS.filter((tip) => tip.when == null);
    expect(new Set(days(general.length).map((day) => tipOfTheDay(calm, day).id)).size).toBe(general.length);
  });

  it("answer the user's situation every other day, and only then", () => {
    expect(days(30).some((day) => tipOfTheDay(calm, day).when != null)).toBe(false);
    expect(days(4).filter((day) => tipOfTheDay(inDebt, day).when === "debt")).toHaveLength(2);
    expect(days(4).filter((day) => tipOfTheDay(overBudget, day).id === "stick-to-your-budget")).toHaveLength(2);
  });

  it("stay hidden until the next day", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value); } };
    const [today, tomorrow] = days(2) as [Date, Date];
    hideTipToday(today, storage);
    expect(isTipHidden(today, storage)).toBe(true);
    expect(isTipHidden(tomorrow, storage)).toBe(false);
  });

  it("ignore an unknown id", () => { expect(tipById("nope")).toBeUndefined(); });
});
