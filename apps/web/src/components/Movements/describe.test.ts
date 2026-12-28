import { describe, expect, it } from "vitest";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { operationDay, operationTitleIn } from "./describe.ts";

const t = ((key: string, values?: { account?: string }) => values?.account == null ? key : `${key}:${values.account}`) as never;
const snapshot = { accounts: [{ id: "cash", name: "Espèces" }, { id: "momo", name: "Mobile money" }], categories: [], goals: [] } as unknown as FinancialStateSnapshot;
const transfer = { kind: "transfer", accountId: "momo", toAccountId: "cash", isLegacyExternal: false, externalDestination: null, note: "" } as unknown as FinancialOperation;

describe("a movement seen from one account", () => {
  it("names the other account of a transfer, from either side", () => {
    expect(operationTitleIn("cash", transfer, snapshot, t)).toBe("account.from:Mobile money");
    expect(operationTitleIn("momo", transfer, snapshot, t)).toBe("account.to:Espèces");
  });

  it("says today and yesterday in words, across a new month", () => {
    const now = new Date(2026, 11, 1, 8).getTime();
    expect(operationDay(new Date(2026, 11, 1, 1).getTime(), now, "fr", t)).toBe("dashboard.today");
    expect(operationDay(new Date(2026, 10, 30, 23).getTime(), now, "fr", t)).toBe("dashboard.yesterday");
    expect(operationDay(new Date(2026, 10, 29).getTime(), now, "fr", t)).toContain("29");
  });
});
