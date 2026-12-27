import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  setupMasterKey: vi.fn(), setStoredBaseCurrency: vi.fn(), createAccount: vi.fn(), saveFirstSessionState: vi.fn(),
  deleteEvent: vi.fn(), deleteSettings: vi.fn(), deleteKey: vi.fn(),
}));
vi.mock("@/crypto/keyManagement.ts", () => ({ setupMasterKey: calls.setupMasterKey }));
vi.mock("@/domain/currencyStore.ts", () => ({ BASE_CURRENCY_SETTING_ID: "baseCurrency", setStoredBaseCurrency: calls.setStoredBaseCurrency }));
vi.mock("@/firstSession/firstSession.ts", () => ({ FIRST_SESSION_SETTING_ID: "firstSession", saveFirstSessionState: calls.saveFirstSessionState }));
vi.mock("@/pillars/state/index.ts", () => ({ createAccount: calls.createAccount }));
vi.mock("@/db/schema.ts", () => ({ db: {
  financialEvents: { delete: calls.deleteEvent }, appSettings: { bulkDelete: calls.deleteSettings }, keyMeta: { delete: calls.deleteKey },
} }));
import { createSpace } from "./createSpace.ts";

const key = {} as never;
const space = { passphrase: "mangue tambour soleil panier", currency: "XOF", accountName: "Espèces" };

beforeEach(() => {
  vi.resetAllMocks();
  calls.setupMasterKey.mockResolvedValue(key);
  calls.createAccount.mockResolvedValue("event-1");
});

describe("createSpace", () => {
  it("encrypts with the given phrase, in the chosen currency, and gives the key back", async () => {
    expect(await createSpace(space)).toBe(key);
    expect(calls.setupMasterKey).toHaveBeenCalledWith(space.passphrase);
    expect(calls.setStoredBaseCurrency).toHaveBeenCalledWith("XOF", key);
    expect(calls.createAccount).toHaveBeenCalledWith(expect.objectContaining({ name: "Espèces", initialBalance: { minorUnits: 0, currency: "XOF" } }));
    expect(calls.deleteKey).not.toHaveBeenCalled();
  });

  it.each([["saving the first session", calls.saveFirstSessionState], ["choosing the currency", calls.setStoredBaseCurrency]] as const)("leaves nothing behind when %s fails", async (_step, failing) => {
    failing.mockRejectedValueOnce(new Error("storage full"));
    await expect(createSpace(space)).rejects.toThrow("storage full");
    if (calls.createAccount.mock.calls.length > 0) expect(calls.deleteEvent).toHaveBeenCalledWith("event-1");
    expect(calls.deleteSettings).toHaveBeenCalledWith(["baseCurrency", "firstSession"]);
    expect(calls.deleteKey).toHaveBeenCalledWith("primary");
  });

  it("undoes nothing when a space already exists", async () => {
    calls.setupMasterKey.mockRejectedValueOnce(new Error("already exists"));
    await expect(createSpace(space)).rejects.toThrow("already exists");
    expect(calls.deleteKey).not.toHaveBeenCalled();
    expect(calls.deleteSettings).not.toHaveBeenCalled();
  });

  it("does not look for an event when the account was never written", async () => {
    calls.createAccount.mockRejectedValueOnce(new Error("storage full"));
    await expect(createSpace(space)).rejects.toThrow("storage full");
    expect(calls.deleteEvent).not.toHaveBeenCalled();
    expect(calls.deleteKey).toHaveBeenCalledWith("primary");
  });
});
