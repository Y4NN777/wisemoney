import { cashEffect, type DateRange } from "@/analytics/dashboard.ts";
import { summarizeMonthlyActivity } from "@/analytics/operations.ts";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot, MoneyDTO } from "@/domain/financialState.ts";

const WEEK_DAYS = 7;

export type DayBalance = { day: number; balance: number };

/**
 * What was left at the end of each day of a period, counted back from the balance now. Counting by the day things
 * happened keeps a movement noted late, or corrected since, in its own month.
 * `since` is when the money was first told: nothing is known before it, so a period that ends earlier gives null.
 */
export function selectDailyBalances(
  now: { balance: MoneyDTO; asOf: number },
  operations: readonly FinancialOperation[],
  range: DateRange,
  since: number | null,
): { opening: number; days: DayBalance[] } | null {
  if (since != null && since > range.end) return null;
  const first = new Date(range.start);
  const changes = Array.from({ length: new Date(range.end).getDate() }, () => 0);
  let balance = now.balance.minorUnits;
  for (const operation of operations) {
    if (operation.timestamp < range.start || operation.timestamp > now.asOf) continue;
    const change = cashEffect(operation, now.balance.currency);
    balance -= change;
    if (operation.timestamp > range.end) continue;
    const index = new Date(operation.timestamp).getDate() - 1;
    changes[index] = (changes[index] ?? 0) + change;
  }
  const skipped = since != null && since > range.start ? new Date(since).getDate() - 1 : 0;
  const opening = balance;
  const days = changes.map((change, index) => {
    balance += change;
    return { day: new Date(first.getFullYear(), first.getMonth(), index + 1).getTime(), balance };
  });
  return { opening, days: days.slice(skipped) };
}

/** When the person's money was first told: the first account opened, or a movement dated before it. */
export function firstKnownDay(accounts: FinancialStateSnapshot["accounts"], operations: readonly FinancialOperation[]): number | null {
  const opened = accounts.map((account) => account.openedAt);
  if (opened.length === 0 || opened.some((timestamp) => timestamp == null)) return null;
  return [...opened, ...operations.map((operation) => operation.timestamp)].reduce<number>((least, timestamp) => Math.min(least, timestamp ?? least), Infinity);
}

export type MonthWeek = { firstDay: number; lastDay: number; received: number; spent: number };

/** The month in weeks counted from the 1st; the last days of a long month stand on their own. */
export function selectMonthWeeks(operations: readonly FinancialOperation[], range: DateRange, currency: string): MonthWeek[] {
  const first = new Date(range.start);
  const lastOfRange = new Date(range.end).getDate();
  const weeks: MonthWeek[] = [];
  for (let firstDay = 1; firstDay <= lastOfRange; firstDay += WEEK_DAYS) {
    const end = Math.min(range.end, new Date(first.getFullYear(), first.getMonth(), firstDay + WEEK_DAYS).getTime() - 1);
    const { received, spent } = summarizeMonthlyActivity({
      operations, start: new Date(first.getFullYear(), first.getMonth(), firstDay).getTime(), end, accountId: null, displayCurrency: currency,
    });
    weeks.push({ firstDay, lastDay: new Date(end).getDate(), received: received.minorUnits, spent: spent.minorUnits });
  }
  return weeks;
}
