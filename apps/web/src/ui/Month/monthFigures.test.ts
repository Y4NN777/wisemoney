import { describe, expect, it } from "vitest";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import { selectDailyBalances, selectMonthWeeks } from "./monthFigures.ts";

const XOF = (minorUnits: number) => ({ minorUnits, currency: "XOF" });
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();
const op = (day: number, kind: "income" | "expense", minorUnits: number) => ({
  id: `${day}${kind}`, timestamp: at(day), kind, direction: kind, cashFlowRole: kind, amount: XOF(minorUnits), displayAmount: XOF(minorUnits), destinationAmount: null, accountId: "a", toAccountId: null, categoryId: null, isLegacyExternal: false,
}) as unknown as FinancialOperation;
const transfer = { ...op(6, "expense", 9_000), kind: "transfer", direction: null, cashFlowRole: "neutral", toAccountId: "b" } as unknown as FinancialOperation;
const operations = [op(3, "income", 150_000), op(5, "expense", 45_000), transfer, op(28, "expense", 10_050)];
const range = { start: new Date(2026, 11, 1).getTime(), end: at(28, 14) };

const NOW = at(28, 14);
const daily = (balance: number, list: FinancialOperation[], bounds = range, since: number | null = null, asOf = NOW) => {
  const result = selectDailyBalances({ balance: XOF(balance), asOf }, list, bounds, since);
  if (result == null) throw new Error("expected balances");
  return result;
};

describe("the balance day by day", () => {
  it("counts a past month by the day things happened, whenever they were noted", () => {
    const november = { start: new Date(2026, 10, 1).getTime(), end: range.start - 1 };
    const late = { ...op(1, "expense", 10_000), timestamp: new Date(2026, 10, 28, 12).getTime() };
    const { opening, days } = daily(290_000, [...operations, late], november);
    expect(opening).toBe(205_050);
    expect(days.at(-1)?.balance).toBe(195_050);
  });

  it("starts the day the money was first told, and says nothing of a month before", () => {
    const { days } = daily(300_000, operations.slice(3), range, at(15));
    expect(days[0]).toEqual({ day: new Date(2026, 11, 15).getTime(), balance: 310_050 });
    expect(selectDailyBalances({ balance: XOF(1), asOf: NOW }, [], { start: 0, end: range.start - 1 }, at(15))).toBeNull();
  });

  it("gives what was left at the end of each day, and ends on today's balance", () => {
    const { opening, days } = daily(300_000, operations, range);
    expect(opening).toBe(205_050);
    expect(days).toHaveLength(28);
    expect(days.map((day) => day.balance).filter((balance, index, all) => balance !== all[index - 1])).toEqual([205_050, 355_050, 310_050, 300_000]);
    expect(days[4]).toEqual({ day: new Date(2026, 11, 5).getTime(), balance: 310_050 });
  });

  it("has one day on the 1st", () => {
    expect(daily(5, [], { start: range.start, end: range.start }).days).toEqual([{ day: range.start, balance: 5 }]);
  });
});

describe("the month week by week", () => {
  it("stops at today and counts no transfer between accounts", () => {
    const weeks = selectMonthWeeks(operations, range, "XOF");
    expect(weeks.map((week) => [week.firstDay, week.lastDay, week.received, week.spent])).toEqual([[1, 7, 150_000, 45_000], [8, 14, 0, 0], [15, 21, 0, 0], [22, 28, 0, 10_050]]);
  });

  it("ends a long month with its last days", () => {
    expect(selectMonthWeeks([], { start: range.start, end: new Date(2027, 0, 1).getTime() - 1 }, "XOF").at(-1)).toMatchObject({ firstDay: 29, lastDay: 31 });
  });
});
