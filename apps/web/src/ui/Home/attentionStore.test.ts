import { describe, expect, it } from "vitest";
import type { DashboardAlert } from "@/analytics/dashboard.ts";
import {
  dismissAlert,
  loadAttentionStates,
  markAlertRead,
  restoreAlert,
  selectHomeAlerts,
  selectVisibleAlerts,
  snoozeAlert,
} from "./attentionStore.ts";

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

const alert: DashboardAlert = {
  id: "budget-threshold:food:2026-08:90",
  kind: "budget_threshold",
  severity: "attention",
  entityId: "food",
  threshold: 90,
};

describe("dashboard attention state", () => {
  it("persists read and dismissed state against a stable alert id", () => {
    const store = storage();
    markAlertRead(alert.id, 10, store);
    dismissAlert(alert.id, 20, store);
    expect(loadAttentionStates(store)[alert.id]).toEqual({ readAt: 10, dismissedAt: 20, snoozedUntil: null });
    expect(selectVisibleAlerts([alert], loadAttentionStates(store), 30)).toEqual([]);
  });

  it("temporarily hides snoozed alerts and restores them after the deadline", () => {
    const store = storage();
    snoozeAlert(alert.id, 100, store);
    const states = loadAttentionStates(store);
    expect(selectVisibleAlerts([alert], states, 99)).toEqual([]);
    expect(selectVisibleAlerts([alert], states, 100)).toEqual([alert]);
  });

  it("supports undo after a dismissal", () => {
    const store = storage();
    dismissAlert(alert.id, 10, store);
    restoreAlert(alert.id, store);
    expect(selectVisibleAlerts([alert], loadAttentionStates(store), 20)).toEqual([alert]);
  });

  it("ignores corrupt persisted state", () => {
    const store = storage();
    store.setItem("wisemoney.dashboard.attention.v1", "not-json");
    expect(loadAttentionStates(store)).toEqual({});
  });
});

describe("selectHomeAlerts", () => {
  const info: DashboardAlert = { id: "info", kind: "spending_from_balance", severity: "info", entityId: "x", threshold: null };
  const attention: DashboardAlert = { id: "attention", kind: "budget_threshold", severity: "attention", entityId: "b", threshold: 90 };
  const critical: DashboardAlert = { id: "critical", kind: "negative_cash_flow", severity: "critical", entityId: "m", threshold: null };

  it("keeps everything when no limit is set", () => {
    expect(selectHomeAlerts([info, critical, attention], null)).toEqual({ actionable: [critical, attention], informational: [info] });
  });

  it("gives the single Home slot to the actionable alert over an informational one", () => {
    expect(selectHomeAlerts([info, critical, attention], 1)).toEqual({ actionable: [critical], informational: [] });
  });

  it("lets an informational strip through only when actionable alerts leave room", () => {
    expect(selectHomeAlerts([info], 1)).toEqual({ actionable: [], informational: [info] });
    expect(selectHomeAlerts([info, attention], 2)).toEqual({ actionable: [attention], informational: [info] });
  });
});
