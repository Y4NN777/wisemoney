import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import type { ReminderQueueEntry, ReminderSettings, ReminderType } from "./types.ts";
import { DEFAULT_REMINDER_SETTINGS, normaliseSettings } from "./settings.ts";

export const DAY_MS = 24 * 60 * 60 * 1000;

function localDayOffset(timestamp: number, days: number): number {
  const date = new Date(timestamp);
  date.setDate(date.getDate() - days);
  return date.getTime();
}

function stablePart(value: string): string {
  return encodeURIComponent(value);
}

function makeEntry(
  type: ReminderType,
  entityId: string,
  label: string,
  dueAt: number,
  leadDays: number | null,
  budgetThreshold: 70 | 90 | 100 | null = null,
  triggerAt = leadDays == null ? dueAt : localDayOffset(dueAt, leadDays),
): ReminderQueueEntry {
  const occurrenceKey = `${type}:${stablePart(entityId)}:${dueAt}`;
  const stage = budgetThreshold == null ? `j-${leadDays ?? 0}` : `threshold-${budgetThreshold}`;
  return {
    id: `${occurrenceKey}:${stage}`,
    type,
    entityId,
    label,
    occurrenceKey,
    dueAt,
    triggerAt,
    leadDays,
    budgetThreshold,
  };
}

function addTimedOccurrence(
  entries: ReminderQueueEntry[],
  type: ReminderType,
  entityId: string,
  label: string,
  dueAt: number,
  settings: ReminderSettings,
): void {
  const typeSettings = settings.types[type];
  if (!typeSettings.enabled || !Number.isSafeInteger(dueAt) || dueAt < 0) return;
  for (const leadDays of typeSettings.leadDays) {
    entries.push(makeEntry(type, entityId, label, dueAt, leadDays));
  }
}

function nextWeeklyReviewAt(now: number, settings: ReminderSettings): number {
  const occurrence = new Date(now);
  occurrence.setHours(settings.weeklyReview.hour, 0, 0, 0);
  const daysUntilReview = (settings.weeklyReview.weekday - occurrence.getDay() + 7) % 7;
  occurrence.setDate(occurrence.getDate() + daysUntilReview);
  if (occurrence.getTime() <= now) occurrence.setDate(occurrence.getDate() + 7);
  return occurrence.getTime();
}

function isSameLocalDay(left: number, right: number): boolean {
  const a = new Date(left);
  const b = new Date(right);
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

function advanceRecurringDate(
  frequency: "weekly" | "monthly" | "yearly",
  timestamp: number,
  anchorDay: number,
): number {
  const date = new Date(timestamp);
  if (frequency === "weekly") {
    date.setDate(date.getDate() + 7);
    return date.getTime();
  }
  date.setDate(1);
  if (frequency === "monthly") date.setMonth(date.getMonth() + 1);
  else date.setFullYear(date.getFullYear() + 1);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(anchorDay, lastDay));
  return date.getTime();
}

export function nextRecurringDue(
  frequency: "weekly" | "monthly" | "yearly",
  startDate: number,
  lastRealised: number | null,
  now: number,
): number | null {
  if (!Number.isSafeInteger(startDate) || startDate < 0) return null;
  let dueAt = startDate;
  const anchorDay = new Date(startDate).getDate();
  while (
    (lastRealised != null && dueAt <= lastRealised) ||
    (dueAt <= now && !isSameLocalDay(dueAt, now))
  ) {
    const next = advanceRecurringDate(frequency, dueAt, anchorDay);
    if (!Number.isSafeInteger(next) || next <= dueAt) return null;
    dueAt = next;
  }
  return dueAt;
}

function structuralDueDate(value: unknown): number | null {
  if (value == null || typeof value !== "object" || !("dueDate" in value)) return null;
  const dueDate = (value as { dueDate?: unknown }).dueDate;
  return Number.isSafeInteger(dueDate) && (dueDate as number) >= 0 ? dueDate as number : null;
}

function periodEnd(periodMonth: string): number | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodMonth)) return null;
  const [yearText, monthText] = periodMonth.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  return new Date(year, month, 0, 23, 59, 59, 999).getTime();
}

function currentPeriodMonth(now: number): string {
  const date = new Date(now);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function collapseMissed(entries: ReminderQueueEntry[], now: number): ReminderQueueEntry[] {
  const byOccurrence = new Map<string, ReminderQueueEntry[]>();
  for (const entry of entries) {
    const grouped = byOccurrence.get(entry.occurrenceKey) ?? [];
    grouped.push(entry);
    byOccurrence.set(entry.occurrenceKey, grouped);
  }

  const result: ReminderQueueEntry[] = [];
  for (const grouped of byOccurrence.values()) {
    const missed = grouped
      .filter((entry) => entry.triggerAt <= now)
      .sort((left, right) => right.triggerAt - left.triggerAt || left.id.localeCompare(right.id));
    if (missed[0] != null) result.push(missed[0]);
    result.push(...grouped.filter((entry) => entry.triggerAt > now));
  }
  return result;
}

export function compareQueueEntries(left: ReminderQueueEntry, right: ReminderQueueEntry): number {
  return left.triggerAt - right.triggerAt ||
    left.dueAt - right.dueAt ||
    left.type.localeCompare(right.type) ||
    left.id.localeCompare(right.id);
}

/** Pure projection from the encrypted financial snapshot to a structural queue. */
export function computeReminderQueue(
  snapshot: FinancialStateSnapshot,
  settings: ReminderSettings = DEFAULT_REMINDER_SETTINGS,
  now = Date.now(),
): ReminderQueueEntry[] {
  const config = normaliseSettings(settings);
  const entries: ReminderQueueEntry[] = [];
  if (!config.enabled) return entries;

  if (config.types.weekly_review.enabled) {
    const dueAt = nextWeeklyReviewAt(now, config);
    addTimedOccurrence(
      entries,
      "weekly_review",
      "weekly-review",
      "Weekly review",
      dueAt,
      config,
    );
  }

  for (const item of snapshot.plannedExpenses) {
    if (item.status === "pending" && item.dueDate != null) {
      addTimedOccurrence(entries, "planned_expense", item.id, item.label, item.dueDate, config);
    }
  }

  for (const item of snapshot.recurringItems) {
    if (item.isArchived) continue;
    const dueAt = nextRecurringDue(item.frequency, item.startDate, item.lastRealised, now);
    if (dueAt != null) addTimedOccurrence(entries, "recurring_item", item.id, item.label, dueAt, config);
  }

  if (config.types.budget_threshold.enabled) {
    const periodMonth = currentPeriodMonth(now);
    for (const budget of snapshot.budgets) {
      if (budget.isArchived || budget.periodMonth !== periodMonth) continue;
      const percentage = snapshot.budgetProgress[budget.id]?.percentage;
      if (percentage == null || !Number.isFinite(percentage)) continue;
      const crossed = config.budgetThresholds.filter((threshold) => percentage >= threshold).at(-1);
      const dueAt = periodEnd(budget.periodMonth);
      if (crossed != null && dueAt != null) {
        entries.push(makeEntry(
          "budget_threshold",
          budget.id,
          budget.name,
          dueAt,
          null,
          crossed,
          now,
        ));
      }
    }
  }

  for (const item of snapshot.debtCredits) {
    if (item.status === "settled") continue;
    const dueAt = structuralDueDate(item);
    if (dueAt == null) continue;
    addTimedOccurrence(
      entries,
      item.kind === "debt" ? "debt_due" : "receivable_due",
      item.id,
      item.partyName,
      dueAt,
      config,
    );
  }

  const unique = new Map<string, ReminderQueueEntry>();
  for (const entry of collapseMissed(entries, now)) unique.set(entry.id, entry);
  return [...unique.values()].sort(compareQueueEntries);
}
