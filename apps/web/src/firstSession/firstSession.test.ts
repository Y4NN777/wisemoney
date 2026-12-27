import { beforeEach, describe, expect, it, vi } from "vitest";
const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock("../db/schema.ts", () => ({ db: { appSettings: {
  get: vi.fn((id: string) => Promise.resolve(store.get(id))),
  put: vi.fn((record: { id: string }) => { store.set(record.id, record); return Promise.resolve(); }),
} } }));
import type { MasterKey } from "../crypto/envelope.ts";
import { GUIDE_STEPS, isAccountsCustomised, isPlanStepDone, loadFirstSessionState, saveFirstSessionState, selectGuide, updateFirstSessionState, type FirstSessionState } from "./firstSession.ts";

const empty = { accounts: [], budgets: [], goals: [], plannedExpenses: [], recurringItems: [], debtCredits: [] } as never;
const withAccounts = (...names: string[]) => ({ ...(empty as object), accounts: names.map((name) => ({ id: name, name, isActive: true })) }) as never;
const withBudget = (snapshot: object) => ({ ...snapshot, budgets: [{ isArchived: false }] }) as never;
const defaults = ["Cash", "Espèces"];
const fresh: FirstSessionState = { completed: false, planLater: false, accountsDone: false };
const guide = (input: { snapshot?: never; hasMovement?: boolean; state?: FirstSessionState | null }) =>
  selectGuide({ snapshot: withAccounts("Espèces"), hasMovement: false, state: fresh, defaultAccountNames: defaults, ...input });

describe("the guide on Home", () => {
  it("asks for the accounts first, then a movement, then a budget", () => {
    expect([...GUIDE_STEPS]).toEqual(["accounts", "movement", "plan"]);
    expect(guide({})?.next).toBe("accounts");
    expect(guide({ state: { ...fresh, accountsDone: true } })?.next).toBe("movement");
    expect(guide({ state: { ...fresh, accountsDone: true }, hasMovement: true })?.next).toBe("plan");
    expect(guide({ state: { ...fresh, accountsDone: true }, hasMovement: true, snapshot: withBudget(withAccounts("Espèces")) })?.next).toBeNull();
  });

  it("counts a step done out of order, and still asks for the one before", () => {
    const movementFirst = guide({ hasMovement: true });
    expect(movementFirst).toEqual({ done: { accounts: false, movement: true, plan: false }, next: "accounts" });
    expect(guide({ snapshot: withBudget(withAccounts("Espèces")) })).toEqual({ done: { accounts: false, movement: false, plan: true }, next: "accounts" });
  });

  it("does not ask an older space again where its money is, once it has movements or its own accounts", () => {
    const older: FirstSessionState = { completed: false, planLater: false };
    expect(guide({ state: older })?.next).toBe("accounts");
    expect(guide({ state: older, hasMovement: true })?.next).toBe("plan");
    expect(guide({ state: older, snapshot: withAccounts("Orange Money") })?.next).toBe("movement");
  });

  it("is over once stored as such, and never shown to a space that has movements and no state", () => {
    expect(guide({ state: { ...fresh, completed: true }, hasMovement: true })).toBeNull();
    expect(guide({ state: null, hasMovement: true })).toBeNull();
    expect(guide({ state: null })?.next).toBe("accounts");
  });

  it("sees a renamed or a second account as customised, in any locale", () => {
    expect(isAccountsCustomised(withAccounts("Cash"), defaults)).toBe(false);
    expect(isAccountsCustomised(withAccounts("Espèces"), defaults)).toBe(false);
    expect(isAccountsCustomised(withAccounts("Banque"), defaults)).toBe(true);
    expect(isAccountsCustomised(withAccounts("Cash", "Savings"), defaults)).toBe(true);
  });

  it("counts any live planning item as a plan", () => {
    expect(isPlanStepDone(empty)).toBe(false);
    expect(isPlanStepDone({ ...(empty as object), budgets: [{ isArchived: true }] } as never)).toBe(false);
    expect(isPlanStepDone({ ...(empty as object), plannedExpenses: [{ status: "pending" }] } as never)).toBe(true);
  });
});

describe("what is stored about it", () => {
  beforeEach(() => store.clear());
  const key = async () => ({ key: await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]) }) as MasterKey;

  it("changes one answer and keeps the others", async () => {
    const masterKey = await key();
    await saveFirstSessionState(fresh, masterKey);
    await updateFirstSessionState({ accountsDone: true }, masterKey);
    await updateFirstSessionState({ completed: true }, masterKey);
    expect(await loadFirstSessionState(masterKey)).toEqual({ completed: true, planLater: false, accountsDone: true });
  });

  it("tells a space older than the accounts question from one that has not answered", async () => {
    const masterKey = await key();
    await saveFirstSessionState({ completed: false, planLater: false }, masterKey);
    expect(await loadFirstSessionState(masterKey)).toEqual({ completed: false, planLater: false });
  });
});
