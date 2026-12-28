import { describe, expect, it } from "vitest";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { selectCurrenciesLeftOut, selectMonthSpending, selectRecentMovements } from "./homeSelectors.ts";

function operation(overrides: Partial<FinancialOperation> & { id: string; timestamp: number }): FinancialOperation {
  return {
    kind: "expense",
    direction: "expense",
    amount: { minorUnits: 100, currency: "XOF" },
    displayAmount: { minorUnits: 100, currency: "XOF" },
    destinationAmount: null,
    note: "",
    merchant: null,
    accountId: "cash",
    toAccountId: null,
    externalDestination: null,
    categoryId: "food",
    goalId: null,
    recurringItemId: null,
    cashFlowRole: "expense",
    isLegacyExternal: false,
    ...overrides,
  };
}

describe("selectRecentMovements", () => {
  const ops = [
    operation({ id: "a", timestamp: 100 }),
    operation({ id: "b", timestamp: 300 }),
    operation({ id: "c", timestamp: 200 }),
    operation({ id: "d", timestamp: 300 }),
    operation({ id: "future", timestamp: 900 }),
    operation({ id: "transfer", timestamp: 250, kind: "transfer", direction: null, accountId: "cash", toAccountId: "savings", cashFlowRole: "neutral" }),
  ];

  it("returns the newest first, capped, and never past the period end", () => {
    const result = selectRecentMovements(ops, { end: 500, limit: 3 });
    expect(result.map((item) => item.id)).toEqual(["d", "b", "transfer"]);
  });

  it("breaks timestamp ties on id so the order is stable", () => {
    const result = selectRecentMovements(ops, { end: 500, limit: 2 });
    expect(result.map((item) => item.id)).toEqual(["d", "b"]);
  });

  it("is empty for no operations", () => {
    expect(selectRecentMovements([], { end: 500, limit: 5 })).toEqual([]);
  });
});

describe("selectMonthSpending", () => {
  const spend = (id: string, categoryId: string, minorUnits: number) => operation({ id, timestamp: 100, categoryId, displayAmount: { minorUnits, currency: "XOF" } });

  it("names the three biggest categories; they and the others add up to what was spent", () => {
    const month = selectMonthSpending([spend("1", "home", 45_000), spend("2", "food", 12_750), spend("3", "bills", 9_800), spend("4", "fuel", 1_200), spend("5", "gift", 300)], { start: 0, end: 500 }, "XOF");
    expect(month.categories.map((item) => item.categoryId)).toEqual(["home", "food", "bills"]);
    expect(month.others.minorUnits).toBe(1_500);
    expect(month.spent.minorUnits).toBe(69_050);
  });

  it("is zero for a month without spending", () => {
    expect(selectMonthSpending([], { start: 0, end: 500 }, "XOF")).toEqual({ spent: { minorUnits: 0, currency: "XOF" }, categories: [], others: { minorUnits: 0, currency: "XOF" } });
  });
});

describe("selectCurrenciesLeftOut", () => {
  it("names only the currencies of open accounts that have no rate", () => {
    const snapshot = { missingFxCurrencies: ["EUR", "GBP", "USD"], accounts: [{ currency: "XOF", isActive: true }, { currency: "USD", isActive: true }, { currency: "EUR", isActive: false }] } as unknown as FinancialStateSnapshot;
    expect(selectCurrenciesLeftOut(snapshot)).toEqual(["USD"]);
  });
});
