import type { DashboardAlert } from "@/analytics/dashboard.ts";

export const DASHBOARD_ATTENTION_STORAGE_KEY = "wisemoney.dashboard.attention.v1";

export type AttentionState = {
  readAt: number | null;
  dismissedAt: number | null;
  snoozedUntil: number | null;
};

type StoredAttention = {
  version: 1;
  states: Record<string, AttentionState>;
};

type AttentionStorage = Pick<Storage, "getItem" | "setItem">;

const EMPTY_STATE: AttentionState = { readAt: null, dismissedAt: null, snoozedUntil: null };

function defaultStorage(): AttentionStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
function isTimestamp(value: unknown): value is number | null {
  return value === null || (Number.isSafeInteger(value) && (value as number) >= 0);
}

function validState(value: unknown): value is AttentionState {
  if (value == null || typeof value !== "object") return false;
  const state = value as Partial<AttentionState>;
  return isTimestamp(state.readAt) && isTimestamp(state.dismissedAt) && isTimestamp(state.snoozedUntil);
}

function load(storage: AttentionStorage | null): StoredAttention {
  if (storage == null) return { version: 1, states: {} };
  try {
    const raw = storage.getItem(DASHBOARD_ATTENTION_STORAGE_KEY);
    if (raw == null) return { version: 1, states: {} };
    const parsed = JSON.parse(raw) as Partial<StoredAttention>;
    if (parsed.version !== 1 || parsed.states == null || typeof parsed.states !== "object") {
      return { version: 1, states: {} };
    }
    return {
      version: 1,
      states: Object.fromEntries(Object.entries(parsed.states).filter((entry) => validState(entry[1]))),
    };
  } catch {
    return { version: 1, states: {} };
  }
}

function save(value: StoredAttention, storage: AttentionStorage | null): void {
  if (storage == null) return;
  try {
    storage.setItem(DASHBOARD_ATTENTION_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // The dashboard remains functional when storage is unavailable.
  }
}

function update(
  alertId: string,
  patch: Partial<AttentionState>,
  storage: AttentionStorage | null,
): AttentionState {
  const stored = load(storage);
  const next = { ...EMPTY_STATE, ...stored.states[alertId], ...patch };
  stored.states[alertId] = next;
  save(stored, storage);
  return next;
}

export function loadAttentionStates(storage: AttentionStorage | null = defaultStorage()): Record<string, AttentionState> {
  return load(storage).states;
}

export function markAlertRead(alertId: string, now = Date.now(), storage: AttentionStorage | null = defaultStorage()): void {
  update(alertId, { readAt: now }, storage);
}

export function dismissAlert(alertId: string, now = Date.now(), storage: AttentionStorage | null = defaultStorage()): void {
  update(alertId, { dismissedAt: now }, storage);
}

export function snoozeAlert(alertId: string, until: number, storage: AttentionStorage | null = defaultStorage()): void {
  if (!Number.isSafeInteger(until) || until < 0) throw new Error("snooze timestamp is invalid");
  update(alertId, { snoozedUntil: until }, storage);
}

export function restoreAlert(alertId: string, storage: AttentionStorage | null = defaultStorage()): void {
  update(alertId, { dismissedAt: null, snoozedUntil: null }, storage);
}

export function selectVisibleAlerts(
  alerts: readonly DashboardAlert[],
  states: Readonly<Record<string, AttentionState>>,
  now = Date.now(),
): DashboardAlert[] {
  return alerts.filter((alert) => {
    const state = states[alert.id];
    return state?.dismissedAt == null && (state?.snoozedUntil == null || state.snoozedUntil <= now);
  });
}

/**
 * Splits visible alerts into the rows a surface will show. Actionable alerts (attention,
 * critical — already ordered by severity upstream) take the slots first; informational
 * strips only fill what is left, so a capped Home shows the alert that matters most.
 */
export function selectHomeAlerts(
  visible: readonly DashboardAlert[],
  limit: number | null,
): { actionable: DashboardAlert[]; informational: DashboardAlert[] } {
  const actionable = visible.filter((alert) => alert.severity !== "info");
  const informational = visible.filter((alert) => alert.severity === "info");
  if (limit == null) return { actionable, informational };
  const shownActionable = actionable.slice(0, limit);
  return { actionable: shownActionable, informational: informational.slice(0, Math.max(0, limit - shownActionable.length)) };
}
