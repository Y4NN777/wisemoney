import type { ReminderSettings, ReminderStorage, ReminderType, ReminderTypeSettings } from "./types.ts";

export const REMINDERS_CHANGED_EVENT = "wisemoney:reminders-changed";

/**
 * In-app reminders are on by default: they are computed on the device from the vault and send nothing
 * (R1, 2026-10-16; they were opt-in since 2026-08-15 with no recorded reason, so a bell that stayed
 * empty looked broken). System notifications still need the browser permission the user grants.
 */
export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  version: 1,
  enabled: true,
  foregroundSound: false,
  types: {
    weekly_review: { enabled: true, leadDays: [0] },
    planned_expense: { enabled: true, leadDays: [7, 3, 0] },
    recurring_item: { enabled: true, leadDays: [7, 3, 0] },
    budget_threshold: { enabled: true, leadDays: [] },
    debt_due: { enabled: true, leadDays: [7, 3, 0] },
    receivable_due: { enabled: true, leadDays: [7, 3, 0] },
  },
  weeklyReview: { weekday: 0, hour: 18 },
  budgetThresholds: [70, 90, 100],
};

const SETTINGS_STORAGE_KEY = "wisemoney:reminders:settings:v1";

export const REMINDER_TYPES: readonly ReminderType[] = [
  "weekly_review",
  "planned_expense",
  "recurring_item",
  "budget_threshold",
  "debt_due",
  "receivable_due",
];

export const ALLOWED_BUDGET_THRESHOLDS = new Set([70, 90, 100]);

export function defaultStorage(): ReminderStorage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

function cloneDefaultSettings(): ReminderSettings {
  return {
    ...DEFAULT_REMINDER_SETTINGS,
    enabled: DEFAULT_REMINDER_SETTINGS.enabled,
    foregroundSound: DEFAULT_REMINDER_SETTINGS.foregroundSound,
    types: Object.fromEntries(REMINDER_TYPES.map((type) => [
      type,
      {
        enabled: DEFAULT_REMINDER_SETTINGS.types[type].enabled,
        leadDays: [...DEFAULT_REMINDER_SETTINGS.types[type].leadDays],
      },
    ])) as Record<ReminderType, ReminderTypeSettings>,
    weeklyReview: { ...DEFAULT_REMINDER_SETTINGS.weeklyReview },
    budgetThresholds: [...DEFAULT_REMINDER_SETTINGS.budgetThresholds],
  };
}

function normaliseLeadDays(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value)) return [...fallback];
  return [...new Set(value.filter(
    (day): day is number => Number.isSafeInteger(day) && day >= 0 && day <= 365,
  ))].sort((left, right) => right - left);
}

export function normaliseSettings(value: unknown): ReminderSettings {
  const defaults = cloneDefaultSettings();
  if (value == null || typeof value !== "object" || Array.isArray(value)) return defaults;
  const candidate = value as Record<string, unknown>;
  defaults.enabled = typeof candidate.enabled === "boolean" ? candidate.enabled : defaults.enabled;
  defaults.foregroundSound = typeof candidate.foregroundSound === "boolean" ? candidate.foregroundSound : defaults.foregroundSound;
  const candidateTypes = candidate.types != null && typeof candidate.types === "object"
    ? candidate.types as Record<string, unknown>
    : {};
  for (const type of REMINDER_TYPES) {
    const raw = candidateTypes[type];
    if (raw == null || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    defaults.types[type] = {
      enabled: typeof entry.enabled === "boolean"
        ? entry.enabled
        : defaults.types[type].enabled,
      leadDays: normaliseLeadDays(entry.leadDays, defaults.types[type].leadDays),
    };
  }

  const weeklyReview = candidate.weeklyReview;
  if (weeklyReview != null && typeof weeklyReview === "object" && !Array.isArray(weeklyReview)) {
    const raw = weeklyReview as Record<string, unknown>;
    if (Number.isSafeInteger(raw.weekday) && (raw.weekday as number) >= 0 && (raw.weekday as number) <= 6) {
      defaults.weeklyReview.weekday = raw.weekday as number;
    }
    if (Number.isSafeInteger(raw.hour) && (raw.hour as number) >= 0 && (raw.hour as number) <= 23) {
      defaults.weeklyReview.hour = raw.hour as number;
    }
  }

  if (Array.isArray(candidate.budgetThresholds)) {
    const thresholds = [...new Set(candidate.budgetThresholds.filter(
      (threshold): threshold is 70 | 90 | 100 =>
        typeof threshold === "number" && ALLOWED_BUDGET_THRESHOLDS.has(threshold),
    ))].sort((left, right) => left - right);
    defaults.budgetThresholds = thresholds;
  }
  return defaults;
}

export function loadReminderSettings(storage: ReminderStorage | null = defaultStorage()): ReminderSettings {
  if (storage == null) return cloneDefaultSettings();
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    return raw == null ? cloneDefaultSettings() : normaliseSettings(JSON.parse(raw) as unknown);
  } catch {
    return cloneDefaultSettings();
  }
}

export function saveReminderSettings(
  settings: ReminderSettings,
  storage: ReminderStorage | null = defaultStorage(),
): ReminderSettings {
  const normalised = normaliseSettings(settings);
  if (storage != null) storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalised));
  dispatchRemindersChanged();
  return normalised;
}

export function dispatchRemindersChanged(): void {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
  }
}
