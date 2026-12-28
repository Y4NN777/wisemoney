import { describe, expect, it } from "vitest";
import type { DashboardAlert } from "@/analytics/dashboard.ts";
import { selectWiseMessage } from "./wiseMessage.ts";

const alert = (id: string, severity: DashboardAlert["severity"]): DashboardAlert => ({ id, kind: "budget_threshold", severity, entityId: "b", threshold: 70 });
const due = { kind: "due", label: "Loyer", overdue: false, more: 0, href: "/planned-expenses" } as const;
const calm = { nudge: null, alerts: [], offerDeviceUnlock: false, tipHidden: false };

describe("what Wise says", () => {
  it("says one thing, the most pressing first", () => {
    const all = { nudge: due, alerts: [alert("a", "attention")], offerDeviceUnlock: true, tipHidden: false };
    expect(selectWiseMessage(all)).toBe(due);
    expect(selectWiseMessage({ ...all, nudge: null })).toEqual({ kind: "alert", alert: alert("a", "attention") });
    expect(selectWiseMessage({ ...all, nudge: null, alerts: [] })).toEqual({ kind: "deviceUnlock" });
    expect(selectWiseMessage(calm)).toEqual({ kind: "tip" });
  });

  it("leaves plain information to the month's details", () => {
    expect(selectWiseMessage({ ...calm, alerts: [alert("i", "info")] })).toEqual({ kind: "tip" });
  });

  it("invites a question once the tip is put away, so WiseLearn stays one tap away", () => {
    expect(selectWiseMessage({ ...calm, tipHidden: true })).toEqual({ kind: "ask" });
  });

  it("stays quiet until it knows whether the device unlock is on", () => {
    expect(selectWiseMessage({ ...calm, offerDeviceUnlock: null })).toBeNull();
    expect(selectWiseMessage({ ...calm, nudge: due, offerDeviceUnlock: null })).toBe(due);
  });
});
