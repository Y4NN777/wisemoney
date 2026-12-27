export type ReminderType =
  | "weekly_review"
  | "planned_expense"
  | "recurring_item"
  | "budget_threshold"
  | "debt_due"
  | "receivable_due";

export type ReminderTypeSettings = {
  enabled: boolean;
  /** Calendar-day offsets before an occurrence. Zero means the due day. */
  leadDays: number[];
};

export type ReminderSettings = {
  version: 1;
  /** Explicit user opt-in. No reminder is produced while false. */
  enabled: boolean;
  /** Optional cue while the app is open; background sound remains OS-controlled. */
  foregroundSound: boolean;
  types: Record<ReminderType, ReminderTypeSettings>;
  /** Sunday = 0, Saturday = 6. */
  weeklyReview: {
    weekday: number;
    hour: number;
  };
  budgetThresholds: Array<70 | 90 | 100>;
};

export type ReminderQueueEntry = {
  id: string;
  type: ReminderType;
  entityId: string;
  /** Deliberately the only financial copy stored in plaintext; never add amounts or notes. */
  label: string;
  occurrenceKey: string;
  dueAt: number;
  triggerAt: number;
  leadDays: number | null;
  budgetThreshold: 70 | 90 | 100 | null;
};

export type InAppReminder = ReminderQueueEntry & {
  readAt: number | null;
  dismissedAt: number | null;
};

export type ReminderStorage = Pick<Storage, "getItem" | "setItem">;
