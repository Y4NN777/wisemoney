import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { getReminderQueueStorage, notifyReminderQueueUpdated, type LocalReminder, type ReminderLocale, type ReminderQueueStorage } from "@/pwa/reminderQueue.ts";
import type { InAppReminder, ReminderQueueEntry, ReminderSettings, ReminderStorage, ReminderType } from "./types.ts";
import { ALLOWED_BUDGET_THRESHOLDS, REMINDER_TYPES, defaultStorage, dispatchRemindersChanged, loadReminderSettings } from "./settings.ts";
import { DAY_MS, compareQueueEntries, computeReminderQueue } from "./schedule.ts";

export type {
  ReminderType,
  ReminderTypeSettings,
  ReminderSettings,
  ReminderQueueEntry,
  InAppReminder,
} from "./types.ts";
export {
  DEFAULT_REMINDER_SETTINGS,
  loadReminderSettings,
  saveReminderSettings,
  REMINDERS_CHANGED_EVENT,
} from "./settings.ts";
export {
  nextRecurringDue,
  computeReminderQueue,
} from "./schedule.ts";

type StoredReminderQueue = {
  version: 1;
  rebuiltAt: number;
  reminders: InAppReminder[];
};

const QUEUE_STORAGE_KEY = "wisemoney:reminders:queue:v1";

function isQueueEntry(value: unknown): value is InAppReminder {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" &&
    REMINDER_TYPES.includes(item.type as ReminderType) &&
    typeof item.entityId === "string" &&
    typeof item.label === "string" &&
    typeof item.occurrenceKey === "string" &&
    Number.isSafeInteger(item.dueAt) &&
    Number.isSafeInteger(item.triggerAt) &&
    (item.leadDays === null || Number.isSafeInteger(item.leadDays)) &&
    (item.budgetThreshold === null || ALLOWED_BUDGET_THRESHOLDS.has(item.budgetThreshold as number)) &&
    (item.readAt === null || Number.isSafeInteger(item.readAt)) &&
    (item.dismissedAt === null || Number.isSafeInteger(item.dismissedAt));
}

function loadStoredQueue(storage: ReminderStorage | null): StoredReminderQueue {
  if (storage == null) return { version: 1, rebuiltAt: 0, reminders: [] };
  try {
    const raw = storage.getItem(QUEUE_STORAGE_KEY);
    if (raw == null) return { version: 1, rebuiltAt: 0, reminders: [] };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.version !== 1 || !Array.isArray(parsed.reminders)) {
      return { version: 1, rebuiltAt: 0, reminders: [] };
    }
    return {
      version: 1,
      rebuiltAt: Number.isSafeInteger(parsed.rebuiltAt) ? parsed.rebuiltAt as number : 0,
      reminders: parsed.reminders.filter(isQueueEntry),
    };
  } catch {
    return { version: 1, rebuiltAt: 0, reminders: [] };
  }
}

function persistQueue(queue: StoredReminderQueue, storage: ReminderStorage | null): void {
  if (storage != null) storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  dispatchRemindersChanged();
}

function reminderHref(type: ReminderType): string {
  switch (type) {
    case "planned_expense": return "/planned-expenses";
    case "recurring_item": return "/recurring";
    case "budget_threshold": return "/budgets";
    case "debt_due":
    case "receivable_due": return "/debts";
    case "weekly_review": return "/";
  }
}

function currentLocale(): ReminderLocale {
  return typeof document !== "undefined" && document.documentElement.lang.toLowerCase().startsWith("fr")
    ? "fr"
    : "en";
}

/** The weekly review has no user-written label; its text follows the reminder's locale. */
const WEEKLY_REVIEW_LABEL: Record<ReminderLocale, string> = { fr: "Faire le point sur la semaine", en: "Review your week" };

function toLocalReminder(
  reminder: ReminderQueueEntry,
  locale: ReminderLocale,
  now: number,
): LocalReminder {
  return {
    kind: "financial",
    id: reminder.id,
    label: (reminder.type === "weekly_review" ? WEEKLY_REVIEW_LABEL[locale] : reminder.label).trim().slice(0, 120),
    triggerAt: reminder.triggerAt,
    expiresAt: Math.max(reminder.triggerAt + DAY_MS, reminder.dueAt + DAY_MS, now + DAY_MS),
    locale,
    href: reminderHref(reminder.type),
  };
}

export function loadReminderInbox(
  options: { storage?: ReminderStorage | null; now?: number; includeFuture?: boolean } = {},
): InAppReminder[] {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const now = options.now ?? Date.now();
  return loadStoredQueue(storage).reminders
    .filter((reminder) => reminder.dismissedAt == null)
    .filter((reminder) => options.includeFuture === true || reminder.triggerAt <= now)
    .sort(compareQueueEntries);
}

function updateReminder(
  reminderId: string,
  field: "readAt" | "dismissedAt",
  storage: ReminderStorage | null,
  now: number,
): boolean {
  const queue = loadStoredQueue(storage);
  const reminder = queue.reminders.find((candidate) => candidate.id === reminderId);
  if (reminder == null) return false;
  reminder[field] = now;
  persistQueue(queue, storage);
  return true;
}

export function markReminderRead(
  reminderId: string,
  storage: ReminderStorage | null = defaultStorage(),
  now = Date.now(),
): boolean {
  return updateReminder(reminderId, "readAt", storage, now);
}

export function dismissReminder(
  reminderId: string,
  storage: ReminderStorage | null = defaultStorage(),
  now = Date.now(),
): boolean {
  return updateReminder(reminderId, "dismissedAt", storage, now);
}

/** Replaces only financial reminders, preserving the independent WiseHelp coach queue. */
export async function rebuildReminderQueue(
  snapshot: FinancialStateSnapshot,
  options: {
    settings?: ReminderSettings;
    storage?: ReminderStorage | null;
    systemQueue?: ReminderQueueStorage;
    locale?: ReminderLocale;
    serviceWorkerRegistration?: ServiceWorkerRegistration;
    now?: number;
  } = {},
): Promise<InAppReminder[]> {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const now = options.now ?? Date.now();
  const settings = options.settings ?? loadReminderSettings(storage);
  const previousById = new Map(
    loadStoredQueue(storage).reminders.map((reminder) => [reminder.id, reminder]),
  );
  const reminders = computeReminderQueue(snapshot, settings, now).map((entry) => {
    const previous = previousById.get(entry.id);
    return {
      ...entry,
      readAt: previous?.readAt ?? null,
      dismissedAt: previous?.dismissedAt ?? null,
    };
  });
  const systemQueue = options.systemQueue ?? getReminderQueueStorage();
  await systemQueue.replaceScope("financial", reminders.map((reminder) =>
    toLocalReminder(reminder, options.locale ?? currentLocale(), now)
  ));
  persistQueue({ version: 1, rebuiltAt: now, reminders }, storage);
  notifyReminderQueueUpdated(options.serviceWorkerRegistration);
  return reminders;
}
