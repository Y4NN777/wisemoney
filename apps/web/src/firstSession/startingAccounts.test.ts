import { beforeEach, describe, expect, it, vi } from "vitest";

type Account = { id: string; name: string; type: string; currency: string; isActive: boolean; opening: number; moved?: number };
const world = vi.hoisted(() => ({ accounts: [] as Account[], moved: false, failOn: null as string | null, stored: vi.fn() }));
vi.mock("../domain/financialOperations.ts", () => ({ hasAnyMoneyMovement: vi.fn(() => Promise.resolve(world.moved)) }));
vi.mock("../domain/financialState.ts", () => ({ getSnapshot: vi.fn(() => Promise.resolve({ baseCurrency: "XOF", accounts: world.accounts.map((account) => ({ ...account, initialBalance: { minorUnits: account.opening }, balance: { minorUnits: account.opening + (account.moved ?? 0) } })) })) }));
vi.mock("./firstSession.ts", () => ({ updateFirstSessionState: world.stored }));
vi.mock("../pillars/state/index.ts", () => ({
  createAccount: vi.fn(({ name, type, initialBalance }: { name: string; type: string; initialBalance: { minorUnits: number; currency: string } }) => {
    if (world.failOn === name) return Promise.reject(new Error("full"));
    world.accounts.push({ id: `new-${name}`, name, type, currency: initialBalance.currency, isActive: true, opening: initialBalance.minorUnits });
    return Promise.resolve();
  }),
  updateAccount: vi.fn(({ accountId, openingBalance }: { accountId: string; openingBalance: { minorUnits: number } }) => {
    world.accounts.find(({ id }) => id === accountId)!.opening = openingBalance.minorUnits;
    return Promise.resolve();
  }),
  archiveAccount: vi.fn(({ accountId }: { accountId: string }) => { world.accounts.find(({ id }) => id === accountId)!.isActive = false; return Promise.resolve(); }),
}));
import type { MasterKey } from "../crypto/envelope.ts";
import { saveStartingAccounts, type StartingAccount } from "./startingAccounts.ts";

const cash = (minorUnits: number | null): StartingAccount => ({ type: "cash", name: "Espèces", minorUnits });
const momo = (minorUnits: number | null): StartingAccount => ({ type: "mobile_money", name: "Mobile money", minorUnits });
const bank = (minorUnits: number | null): StartingAccount => ({ type: "checking", name: "Banque", minorUnits });
const save = (...chosen: StartingAccount[]) => saveStartingAccounts({ chosen, defaultAccountNames: ["Cash", "Espèces"], masterKey: {} as MasterKey });
const active = () => world.accounts.filter(({ isActive }) => isActive).map(({ name, currency, opening }) => [name, currency, opening]);

describe("saving where the money is", () => {
  beforeEach(() => {
    Object.assign(world, { moved: false, failOn: null, accounts: [{ id: "default", name: "Espèces", type: "cash", currency: "XOF", isActive: true, opening: 0 }] });
    world.stored.mockClear();
  });

  it("uses the account the space came with for cash, and adds the others", async () => {
    await save(cash(15000), momo(null));
    expect(active()).toEqual([["Espèces", "XOF", 15000], ["Mobile money", "XOF", 0]]);
    expect(world.stored).toHaveBeenCalledWith({ accountsDone: true }, expect.anything());
  });

  it("recognises that account in the other language", async () => {
    world.accounts[0]!.name = "Cash";
    await save(cash(500));
    expect(active()).toEqual([["Cash", "XOF", 500]]);
  });

  it("removes it when there is no cash, unless something was already recorded in it", async () => {
    await save(bank(38000));
    expect(active()).toEqual([["Banque", "XOF", 38000]]);
    world.moved = true;
    world.accounts = [{ id: "default", name: "Espèces", type: "cash", currency: "XOF", isActive: true, opening: 0 }];
    await save(bank(38000));
    expect(active().map(([name]) => name)).toEqual(["Espèces", "Banque"]);
  });

  it("takes the amount as what is there now, even after a first expense", async () => {
    world.moved = true;
    world.accounts[0]!.moved = -700;
    await save(cash(50000));
    expect(world.accounts[0]!.opening - 700).toBe(50000);
  });

  it("uses an account already renamed or added in Settings", async () => {
    world.accounts[0]!.name = "Portefeuille";
    world.accounts.push({ id: "om", name: "Orange Money", type: "mobile_money", currency: "XOF", isActive: true, opening: 0 });
    await save(cash(100), momo(200));
    expect(active()).toEqual([["Portefeuille", "XOF", 100], ["Orange Money", "XOF", 200]]);
  });

  it("replaces it when the main currency changed before the first movement", async () => {
    world.accounts[0]!.currency = "EUR";
    await save(cash(200));
    expect(active()).toEqual([["Espèces", "XOF", 200]]);
  });

  it("finishes the work when tried again after a failure, without doubling anything", async () => {
    world.failOn = "Banque";
    await expect(save(momo(5000), bank(100))).rejects.toThrow("full");
    expect(world.stored).not.toHaveBeenCalled();
    expect(active().map(([name]) => name)).toEqual(["Espèces", "Mobile money"]);
    world.failOn = null;
    await save(momo(6000), bank(100));
    expect(active()).toEqual([["Mobile money", "XOF", 6000], ["Banque", "XOF", 100]]);
  });
});
