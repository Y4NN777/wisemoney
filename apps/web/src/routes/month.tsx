import { createRoute } from "@tanstack/react-router";
import type { Month } from "@/analytics/dateRanges.ts";
import { vaultPage } from "./vaultPage.ts";
import { Route as vaultLayoutRoute } from "./_vault.tsx";

/** `?month=2026-11`; the month still running when absent. */
export type MonthSearch = { month?: string };

export function parseMonthSearch(search: Record<string, unknown>): MonthSearch {
  return typeof search.month === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(search.month) ? { month: search.month } : {};
}

export function monthSearch({ year, month }: Month): MonthSearch {
  return { month: `${year}-${String(month).padStart(2, "0")}` };
}

export const Route = createRoute({
  getParentRoute: () => vaultLayoutRoute,
  path: "/month",
  validateSearch: parseMonthSearch,
  component: vaultPage(() => import("@/ui/Month/index.tsx")),
});
