import { useMemo } from "react";
import { useFinancialState, useTransactionsInRange } from "@/hooks/useFinancialState.ts";
import { orderCategoriesForDirection, recentAccountIds, recentCategoryIds } from "@/domain/captureOrdering.ts";
import type { TransactionDisplay } from "@/domain/financialState.ts";

/** The picked side of a two-way choice; the raised look stays for the one action of the form. */
export const CHOSEN = "border-ocean-primary bg-ocean-wash font-semibold text-ocean-dark hover:bg-ocean-wash";

export type CaptureMode = "transaction" | "transfer" | "goal";

export const DIRECTIONS = ["income", "expense"] as const;

export type Direction = (typeof DIRECTIONS)[number];

export function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Local-noon timestamp for a YYYY-MM-DD date input value (DST-safe). */
export function isoDateToTimestamp(value: string): number {
  return new Date(`${value}T12:00:00`).getTime();
}

export function useActiveAccounts() {
  const { data: snapshot } = useFinancialState();
  const accounts = useMemo(() => snapshot?.accounts.filter((account) => account.isActive) ?? [], [snapshot]);
  const categories = useMemo(() => snapshot?.categories ?? [], [snapshot]);
  return { snapshot, accounts, categories };
}

const RECENT_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

const NO_TRANSACTIONS: TransactionDisplay[] = [];

/** The last 90 days of movements, read once for category order, the recent account and suggestions. */
export function useRecentCaptureTransactions(): TransactionDisplay[] {
  const recentWindow = useMemo(() => ({ start: Date.now() - RECENT_WINDOW_MS, end: Date.now() }), []);
  return useTransactionsInRange(recentWindow.start, recentWindow.end).data ?? NO_TRANSACTIONS;
}

/** Categories ordered for the picker by recent use. */
export function useOrderedCategories(direction: Direction, recentTransactions: readonly TransactionDisplay[]) {
  const { categories } = useActiveAccounts();
  return useMemo(() => orderCategoriesForDirection(
    categories,
    direction,
    recentCategoryIds(recentTransactions),
  ), [categories, direction, recentTransactions]);
}

export function useRecentAccountId(recentTransactions: readonly TransactionDisplay[]): string | null {
  return useMemo(() => recentAccountIds(recentTransactions, 1)[0] ?? null, [recentTransactions]);
}
