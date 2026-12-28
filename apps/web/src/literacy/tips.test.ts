import { readFileSync, readdirSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { hideTipToday, isTipHidden, loadTipQuestion, loadTips, nextTip, openingTip, type LiteracyTip } from "./tips.ts";
import en from "./tips.en.json";
import fr from "./tips.fr.json";

const FOLDER = new URL("../../content/literacy/", import.meta.url);
const lessons = new Map(readdirSync(FOLDER).filter((name) => name.startsWith("area-")).flatMap((name) => {
  const area = JSON.parse(readFileSync(new URL(name, FOLDER), "utf8")) as { lessons: { id: string; sources: string[] }[] };
  return area.lessons.map((lesson) => [lesson.id, lesson.sources] as const);
}));

const TIPS_A_DAY = 7;
const LONGEST_TIP = 130;
const DAY = 86_400_000;
const START = new Date(2026, 11, 1, 12).getTime();
const day = (index: number) => new Date(START + index * DAY);
const calm = { goals: [{}], debtCredits: [], budgetProgress: {} } as unknown as Parameters<typeof openingTip>[1];
const inDebt = { ...calm, debtCredits: [{ kind: "debt", status: "pending" }] } as unknown as typeof calm;
const overBudget = { ...inDebt, budgetProgress: { food: { percentage: 120 } } } as unknown as typeof calm;

function memory() {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value); } };
}

describe("Wise's tips", () => {
  let tips: LiteracyTip[];
  beforeEach(async () => { tips = await loadTips("fr"); });

  it("come from every lesson, each with one of its sources", () => {
    expect(new Set(Object.keys(fr.lessons))).toEqual(new Set(lessons.keys()));
    for (const [id, lesson] of Object.entries(fr.lessons)) {
      for (const tip of lesson.tips) {
        expect(lessons.get(id), tip.text).toContain(tip.source);
        expect(fr.publishers, tip.source).toHaveProperty(tip.source);
      }
    }
  });

  it("are the same in both languages, in the same order", () => {
    const shape = (file: typeof fr | typeof en) => Object.entries(file.lessons).map(([id, lesson]) => [id, lesson.tips.map((tip) => tip.source)]);
    expect(shape(en)).toEqual(shape(fr));
    expect(Object.keys(en.publishers)).toEqual(Object.keys(fr.publishers));
  });

  it("stay short, and are never said twice", async () => {
    for (const list of [tips, await loadTips("en")]) {
      expect(new Set(list.map((tip) => tip.text)).size).toBe(list.length);
      for (const tip of list) expect(tip.text.length, tip.text).toBeLessThanOrEqual(LONGEST_TIP);
    }
  });

  it("last a month at seven a day before one comes back, and change subject each time", () => {
    const storage = memory();
    const seen = tips.map(() => nextTip(tips, storage));
    expect(new Set(seen).size).toBe(tips.length);
    expect(tips.length / TIPS_A_DAY).toBeGreaterThanOrEqual(30);
    seen.slice(1).forEach((position, index) => { expect(tips[position]?.lesson).not.toBe(tips[seen[index] ?? 0]?.lesson); });
    expect(nextTip(tips, storage)).toBe(seen[0]);
  });

  it("start the day with the user's situation, a budget gone over before a debt", () => {
    const storage = memory();
    const lessonAt = (position: number) => tips[position]?.lesson;
    expect(["stick-to-your-budget", "spending-pressure", "essential-and-non-essential"]).toContain(lessonAt(openingTip(tips, overBudget, day(0), storage)));
    expect(openingTip(tips, overBudget, day(0), storage)).toBe(0);
    expect(["how-much-can-you-repay", "when-debt-becomes-too-much", "what-a-loan-really-costs"]).toContain(lessonAt(openingTip(tips, inDebt, day(1), storage)));
    expect(openingTip(tips, calm, day(2), memory())).toBe(0);
  });

  it("stay hidden until the next day", () => {
    const storage = memory();
    hideTipToday(day(0), storage);
    expect(isTipHidden(day(0), storage)).toBe(true);
    expect(isTipHidden(day(1), storage)).toBe(false);
  });

  it("open WiseLearn with the lesson's question, or nothing for an unknown lesson", async () => {
    for (const id of lessons.keys()) expect((await loadTipQuestion(id, "fr")).endsWith("?"), id).toBe(true);
    expect(await loadTipQuestion("nope", "en")).toBe("");
  });
});
