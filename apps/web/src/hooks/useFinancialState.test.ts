import { QueryClient } from "@tanstack/react-query";
import Dexie, { type ObservabilitySet } from "dexie";
import { describe, expect, it, vi } from "vitest";
import { containsFinancialMutation, watchFinancialData } from "./useFinancialState.ts";

describe("cross-tab financial invalidation", () => {
  it.each(["financialEvents", "fxRates", "appSettings"])(
    "recognizes %s mutations",
    (store) => {
      const parts = { [`idb://WiseMoney/${store}/`]: {} } as unknown as ObservabilitySet;
      expect(containsFinancialMutation(parts)).toBe(true);
    },
  );

  it("ignores unrelated encrypted stores", () => {
    const parts = { "idb://WiseMoney/byoProviderKeys/": {} } as unknown as ObservabilitySet;
    expect(containsFinancialMutation(parts)).toBe(false);
  });
});

describe("watchFinancialData", () => {
  it("reads again once per change, however many components watch, until the last one leaves", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue(undefined);
    const change = () => { Dexie.on.storagemutated.fire({ "idb://WiseMoney/financialEvents/": {} } as unknown as ObservabilitySet); };
    const [first, second] = [watchFinancialData(queryClient), watchFinancialData(queryClient)];
    change();
    const once = invalidate.mock.calls.length;
    expect(once).toBeGreaterThan(0);
    expect(new Set(invalidate.mock.calls.map(([filters]) => JSON.stringify(filters))).size).toBe(once);
    first();
    change();
    expect(invalidate).toHaveBeenCalledTimes(once * 2);
    second();
    change();
    expect(invalidate).toHaveBeenCalledTimes(once * 2);
  });
});
