import type { DashboardAlert } from "@/analytics/dashboard.ts";
import type { HomeNudge } from "./homeNudge.ts";

export type WiseMessage =
  | HomeNudge
  | { kind: "alert"; alert: DashboardAlert }
  | { kind: "deviceUnlock" }
  | { kind: "tip" }
  | { kind: "ask" };

/**
 * Wise says one thing at a time. The first that applies wins: money to pay or coming back, what goes over,
 * the faster way in, the tip of the day; with nothing left, an invitation to ask.
 */
export function selectWiseMessage(input: {
  nudge: HomeNudge | null;
  /** Already without those put away. */
  alerts: readonly DashboardAlert[];
  /** Null while it is being looked up: a tip shown meanwhile would be replaced under the reader's eyes. */
  offerDeviceUnlock: boolean | null;
  tipHidden: boolean;
}): WiseMessage | null {
  if (input.nudge != null) return input.nudge;
  const alert = input.alerts.find((candidate) => candidate.severity !== "info");
  if (alert != null) return { kind: "alert", alert };
  if (input.offerDeviceUnlock == null) return null;
  if (input.offerDeviceUnlock) return { kind: "deviceUnlock" };
  return { kind: input.tipHidden ? "ask" : "tip" };
}
