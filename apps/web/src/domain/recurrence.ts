import type { MoneyDTO, RecurringItemState } from "./financialStateTypes.ts";

export function computeNextDueDates(
  frequency: "weekly" | "monthly" | "yearly",
  scheduleStart: number,
  after: number,
  count: number
): number[] {
  const results: number[] = [];
  let cursor = scheduleStart;
  const anchorDay = new Date(scheduleStart).getDate();

  while (cursor <= after) {
    cursor = advanceDueDate(frequency, cursor, anchorDay);
  }
  while (results.length < count) {
    results.push(cursor);
    cursor = advanceDueDate(frequency, cursor, anchorDay);
  }

  return results;
}

function advanceDueDate(
  frequency: "weekly" | "monthly" | "yearly",
  timestamp: number,
  anchorDay: number
): number {
  const date = new Date(timestamp);
  if (frequency === "weekly") {
    date.setDate(date.getDate() + 7);
    return date.getTime();
  }

  date.setDate(1);
  if (frequency === "monthly") {
    date.setMonth(date.getMonth() + 1);
  } else {
    date.setFullYear(date.getFullYear() + 1);
  }
  const lastDayOfTargetMonth = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0
  ).getDate();
  date.setDate(Math.min(anchorDay, lastDayOfTargetMonth));
  return date.getTime();
}

/** The last moment already dealt with. The day itself is still ahead: what is due today stays due until it is realised. */
export function settledUntil(asOfTimestamp: number, lastRealised: number | null): number {
  return Math.max(new Date(asOfTimestamp).setHours(0, 0, 0, 0) - 1, lastRealised ?? Number.MIN_SAFE_INTEGER);
}

export function computeProjectedOccurrences(
  recurringItems: RecurringItemState[],
  asOfTimestamp: number
): {
  label: string;
  amount: MoneyDTO;
  dueDate: number;
}[] {
  const results: {
    label: string;
    amount: MoneyDTO;
    dueDate: number;
  }[] = [];

  for (const item of recurringItems) {
    if (item.isArchived) continue;
    const after = settledUntil(asOfTimestamp, item.lastRealised);
    const dates = computeNextDueDates(item.frequency, item.startDate, after, 5);
    for (const d of dates) {
      results.push({
        label: item.label,
        amount: item.amount,
        dueDate: d,
      });
    }
  }

  results.sort((a, b) => a.dueDate - b.dueDate);
  return results;
}
