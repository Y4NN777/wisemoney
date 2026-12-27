import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tables = vi.hoisted(() => [{ clear: vi.fn() }, { clear: vi.fn() }]);
const transaction = vi.hoisted(() => vi.fn());
vi.mock("@/db/schema.ts", () => ({ db: { tables, transaction } }));
const clearReminderQueue = vi.hoisted(() => vi.fn());
vi.mock("@/pwa/reminderQueue.ts", () => ({ clearReminderQueue }));
import { eraseSpace } from "./eraseSpace.ts";

const OURS = {
  "wisemoney.vault.present.v1": "1", "wisemoney:reminders:queue:v1": "[]", "wisemoney.deviceUnlockOffer.v1": "{}", "wisemoney_default_currency": "XOF",
};
const KEPT = { "wisemoney.theme.preference.v1": "dark", "wisemoney:last-build": "x", "wisemoney.help.admission.v1": "{}", i18nextLng: "fr", other: "1" };

beforeEach(() => {
  vi.resetAllMocks();
  transaction.mockImplementation((_mode: string, _tables: unknown, run: () => Promise<unknown>) => run());
  const store: Record<string, string> = { ...OURS, ...KEPT };
  Object.defineProperty(store, "removeItem", { enumerable: false, value: (key: string) => { delete store[key]; } });
  vi.stubGlobal("localStorage", store);
});
afterEach(() => vi.unstubAllGlobals());

describe("eraseSpace", () => {
  it("empties every table in one transaction and forgets what is about the person", async () => {
    await eraseSpace();
    expect(transaction).toHaveBeenCalledWith("rw", tables, expect.any(Function));
    expect(clearReminderQueue).toHaveBeenCalledOnce();
    for (const table of tables) expect(table.clear).toHaveBeenCalledOnce();
    expect({ ...localStorage }).toEqual(KEPT);
  });

  it("erases nothing when the reminders could not be", async () => {
    clearReminderQueue.mockRejectedValueOnce(new Error("blocked"));
    await expect(eraseSpace()).rejects.toThrow("blocked");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("touches nothing else when the database could not be emptied", async () => {
    transaction.mockRejectedValueOnce(new Error("blocked"));
    await expect(eraseSpace()).rejects.toThrow("blocked");
    expect({ ...localStorage }).toEqual({ ...OURS, ...KEPT });
  });
});
