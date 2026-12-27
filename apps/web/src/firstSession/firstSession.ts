import { db } from "../db/schema.ts";
import { open, seal, type MasterKey } from "../crypto/envelope.ts";
import type { FinancialStateSnapshot } from "../domain/financialState.ts";

/**
 * « Pour commencer » on Home: three things to do, in the order that makes sense to someone who knows
 * nothing yet (their accounts, a first movement, a first budget). What was done is read from the data;
 * only what the data cannot say is stored, encrypted with the rest of the settings. A backup
 * carries it, so a restored space takes the guide up where it was.
 */
export type FirstSessionState = {
  /** The guide is over: everything done, or put off with "Later". */
  completed: boolean;
  planLater: boolean;
  /** The user said where their money is. Absent in spaces older than this question. */
  accountsDone?: boolean;
};
export const GUIDE_STEPS = ["accounts", "movement", "plan"] as const;
export type GuideStep = (typeof GUIDE_STEPS)[number];
export type Guide = {
  done: Record<GuideStep, boolean>;
  /** The step to do now; null once all three are done. */
  next: GuideStep | null;
};

export const FIRST_SESSION_SETTING_ID = "firstSession";
const NOT_STARTED: FirstSessionState = { completed: false, planLater: false };

/** Keeps only what is known from a stored or imported value; null when it is not such a state. */
export function readFirstSessionState(value: unknown): FirstSessionState | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return null;
  const { completed, planLater, accountsDone } = value as Record<string, unknown>;
  return {
    completed: completed === true,
    planLater: planLater === true,
    ...(typeof accountsDone === "boolean" ? { accountsDone } : {}),
  };
}

export async function loadFirstSessionState(masterKey: MasterKey): Promise<FirstSessionState | null> {
  const record = await db.appSettings.get(FIRST_SESSION_SETTING_ID);
  if (record == null) return null;
  const plaintext = await open({ ciphertext: record.ciphertext, iv: record.iv }, masterKey);
  try {
    return readFirstSessionState(JSON.parse(new TextDecoder().decode(plaintext)));
  } finally {
    plaintext.fill(0);
  }
}

export async function saveFirstSessionState(state: FirstSessionState, masterKey: MasterKey): Promise<void> {
  const plaintext = new TextEncoder().encode(JSON.stringify(state));
  let envelope;
  try {
    envelope = await seal(plaintext, masterKey);
  } finally {
    plaintext.fill(0);
  }
  await db.appSettings.put({ id: FIRST_SESSION_SETTING_ID, ciphertext: envelope.ciphertext, iv: envelope.iv });
}

type SnapshotSlice = Pick<FinancialStateSnapshot, "accounts" | "budgets" | "goals" | "plannedExpenses" | "recurringItems" | "debtCredits">;

/** True once the default account is renamed or a second active account exists (any locale's default name). */
export function isAccountsCustomised(snapshot: SnapshotSlice, defaultAccountNames: readonly string[]): boolean {
  const active = snapshot.accounts.filter((account) => account.isActive);
  return active.length > 1 || active.some((account) => !defaultAccountNames.includes(account.name));
}

export function isPlanStepDone(snapshot: SnapshotSlice): boolean {
  return (
    snapshot.budgets.some((item) => !item.isArchived) ||
    snapshot.goals.some((item) => !item.isArchived) ||
    snapshot.plannedExpenses.some((item) => item.status === "pending") ||
    snapshot.recurringItems.some((item) => !item.isArchived) ||
    snapshot.debtCredits.some((item) => item.status !== "settled")
  );
}

/**
 * What is left to do, or null when there is no guide to show. A space with no stored state but with
 * movements in it (an existing user, or a restored backup) never gets one. Each step stands on its
 * own: the capture button and Plan are always there, so they can be done in any order.
 */
export function selectGuide(input: {
  snapshot: SnapshotSlice;
  hasMovement: boolean;
  state: FirstSessionState | null;
  defaultAccountNames: readonly string[];
}): Guide | null {
  const { snapshot, hasMovement, state } = input;
  if (state?.completed === true || (state == null && hasMovement)) return null;
  const done = {
    accounts: state?.accountsDone ?? (hasMovement || isAccountsCustomised(snapshot, input.defaultAccountNames)),
    movement: hasMovement,
    plan: isPlanStepDone(snapshot),
  };
  return { done, next: GUIDE_STEPS.find((step) => !done[step]) ?? null };
}

/** Changes part of what is stored, and leaves the rest as it is. */
export async function updateFirstSessionState(patch: Partial<FirstSessionState>, masterKey: MasterKey): Promise<void> {
  await saveFirstSessionState({ ...(await loadFirstSessionState(masterKey) ?? NOT_STARTED), ...patch }, masterKey);
}
