import type { MasterKey } from "../crypto/envelope.ts";
import { hasAnyMoneyMovement } from "../domain/financialOperations.ts";
import { getSnapshot } from "../domain/financialState.ts";
import { archiveAccount, createAccount, updateAccount } from "../pillars/state/index.ts";
import { updateFirstSessionState } from "./firstSession.ts";

/** Where money usually sits, in the order it is offered. */
export const STARTING_ACCOUNT_TYPES = ["cash", "mobile_money", "checking"] as const;
export type StartingAccountType = (typeof STARTING_ACCOUNT_TYPES)[number];

export type StartingAccount = {
  type: StartingAccountType;
  name: string;
  /** What is in it now, in minor units; null when the user does not say. */
  minorUnits: number | null;
};

/**
 * Turns the answer to "where is your money?" into accounts. The space already has one cash account
 * (it was made with the space): it is the one used for cash, and it goes away if the user has no cash
 * and nothing was recorded yet. It starts from what exists each time, so trying again after a failure
 * finishes the work instead of doubling the accounts.
 */
export async function saveStartingAccounts({ chosen, defaultAccountNames, masterKey }: {
  chosen: readonly StartingAccount[];
  defaultAccountNames: readonly string[];
  masterKey: MasterKey;
}): Promise<void> {
  const hasMovement = await hasAnyMoneyMovement();
  const { accounts, baseCurrency } = await getSnapshot(masterKey);
  const active = accounts.filter((account) => account.isActive);
  const isDefault = (account: { type: string; name: string }) => account.type === "cash" && defaultAccountNames.includes(account.name);
  const kept = new Set<string>();

  for (const { type, name, minorUnits } of chosen) {
    const sameKind = active.filter((account) => account.currency === baseCurrency && account.type === type);
    // An account renamed or added in Settings before answering is the one the user means.
    const existing = sameKind.find((account) => account.name === name) ?? sameKind.find(isDefault) ?? (sameKind.length === 1 ? sameKind[0] : undefined);
    if (existing == null) {
      await createAccount({ name, type, initialBalance: { minorUnits: minorUnits ?? 0, currency: baseCurrency }, masterKey });
      continue;
    }
    kept.add(existing.id);
    if (minorUnits != null) {
      // The user says what is there now: what already moved on the account is taken out of the start.
      const moved = existing.balance.minorUnits - existing.initialBalance.minorUnits;
      await updateAccount({ accountId: existing.id, name: existing.name, type, openingBalance: { minorUnits: minorUnits - moved, currency: baseCurrency }, masterKey });
    }
  }

  // Last, so the space is never left without an account.
  if (!hasMovement) {
    for (const account of active) {
      if (isDefault(account) && !kept.has(account.id)) await archiveAccount({ accountId: account.id, masterKey });
    }
  }
  await updateFirstSessionState({ accountsDone: true }, masterKey);
}
