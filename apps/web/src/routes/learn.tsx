import { createRoute } from "@tanstack/react-router";
import { vaultPage } from "./vaultPage.ts";
import { Route as vaultLayoutRoute } from "./_vault.tsx";

export type LearnSearch = { tip?: string };

/** `?tip=<id>` opens the tutor with that tip's question typed in. */
export function parseLearnSearch(search: Record<string, unknown>): LearnSearch {
  return typeof search.tip === "string" ? { tip: search.tip } : {};
}

export const Route = createRoute({
  getParentRoute: () => vaultLayoutRoute,
  path: "/learn",
  validateSearch: parseLearnSearch,
  component: vaultPage(() => import("../ui/Learn/index.tsx")),
});
