import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot, MoneyDTO } from "@/domain/financialState.ts";
import { selectExpensesByCategory, type CategoryExpense, type DateRange } from "@/analytics/dashboard.ts";

/** Enough to check the last things noted; the rest is Activity. */
export const RECENT_MOVEMENT_LIMIT = 3;

/**
 * Latest movements for Home, from the same operations projection Activity renders so both agree.
 * No lower bound on purpose: "recent" means the latest known movements up to `end`, even on the 1st.
 */
export function selectRecentMovements(
  operations: readonly FinancialOperation[],
  input: { end: number; limit: number },
): FinancialOperation[] {
  return operations
    .filter((operation) => operation.timestamp <= input.end)
    .sort((a, b) => b.timestamp - a.timestamp || b.id.localeCompare(a.id))
    .slice(0, input.limit);
}

/** The biggest categories of the month, and what the others add up to. */
export const SHOWN_CATEGORIES = 3;

export type MonthSpending = {
  spent: MoneyDTO;
  /** Named rows, largest first. */
  categories: CategoryExpense[];
  /** The other categories together; zero when every one is named. */
  others: MoneyDTO;
};

export function selectMonthSpending(operations: readonly FinancialOperation[], range: DateRange, currency: string): MonthSpending {
  const all = selectExpensesByCategory(operations, range, currency);
  const sum = (items: readonly CategoryExpense[]) => ({ minorUnits: items.reduce((total, item) => total + item.amount.minorUnits, 0), currency });
  return { spent: sum(all), categories: all.slice(0, SHOWN_CATEGORIES), others: sum(all.slice(SHOWN_CATEGORIES)) };
}

/** Currencies of accounts left out of the total for want of a rate: without a word, the total would be wrong. */
export function selectCurrenciesLeftOut(snapshot: FinancialStateSnapshot): string[] {
  const missing = new Set(snapshot.missingFxCurrencies);
  return [...new Set(snapshot.accounts.filter((account) => account.isActive && missing.has(account.currency)).map((account) => account.currency))].sort();
}
