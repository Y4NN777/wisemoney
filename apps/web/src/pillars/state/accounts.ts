import type { MasterKey } from "@/crypto/envelope.ts";
import { appendEvent, appendEvents } from "@/domain/eventStore.ts";
import type { MoneyDTO } from "@/domain/financialState.ts";
import { getSnapshot, readTransactionsInRange } from "@/domain/financialState.ts";
import { isAccountArchivable } from "@/domain/accountArchive.ts";
import { ValidationError, type ValidationErrorDetail, nowMs, uuid, validateMoney, validateSafeResult } from "./validation.ts";

export type CreateAccountParams = {
  name: string;
  type: string;
  initialBalance: MoneyDTO;
  masterKey: MasterKey;
};

export async function createAccount(params: CreateAccountParams): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  if (!params.name || params.name.trim().length === 0) {
    errors.push({ field: "name", message: "Account name is required" });
  }
  if (!params.type || params.type.trim().length === 0) {
    errors.push({ field: "type", message: "Account type is required" });
  }
  validateMoney("initialBalance", params.initialBalance, errors);
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "account_created",
    entityId: id,
    payload: {
      name: params.name.trim(),
      type: params.type.trim(),
      initialBalance: {
        minorUnits: params.initialBalance.minorUnits,
        currency: params.initialBalance.currency,
      },
    },
    masterKey: params.masterKey,
  });

  return id;
}

export type UpdateAccountParams = {
  accountId: string;
  name: string;
  type: string;
  /**
   * The corrected opening balance, in the account's currency. A different value appends an
   * account_opening_balance_corrected event: past events stay as they are, and the balance moves
   * by the difference.
   */
  openingBalance?: MoneyDTO;
  masterKey: MasterKey;
};

/** What an update changed, so the UI can say it. */
export type UpdateAccountResult = {
  detailsChanged: boolean;
  /** The new opening balance when it was corrected, otherwise null. */
  openingBalance: MoneyDTO | null;
};

export async function updateAccount(params: UpdateAccountParams): Promise<UpdateAccountResult> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);
  const account = snapshot.accounts.find((a) => a.id === params.accountId);

  if (!params.accountId || params.accountId.trim().length === 0) {
    errors.push({ field: "accountId", message: "Account id is required" });
  } else if (account == null || !account.isActive) {
    errors.push({ field: "accountId", message: "Account not found (INV-EVT-03)" });
  }
  if (!params.name || params.name.trim().length === 0) {
    errors.push({ field: "name", message: "Account name is required" });
  }
  if (!params.type || params.type.trim().length === 0) {
    errors.push({ field: "type", message: "Account type is required" });
  }
  if (params.openingBalance != null) {
    validateMoney("openingBalance", params.openingBalance, errors);
    if (account != null && params.openingBalance.currency !== account.currency) {
      errors.push({ field: "openingBalance.currency", message: "Must match account currency" });
    }
    if (account != null && Number.isSafeInteger(params.openingBalance.minorUnits)) {
      validateSafeResult(
        "openingBalance",
        account.balance.minorUnits - account.initialBalance.minorUnits + params.openingBalance.minorUnits,
        errors,
      );
    }
  }
  if (errors.length > 0 || account == null) {
    throw new ValidationError(errors);
  }

  const name = params.name.trim();
  const type = params.type.trim();
  const detailsChanged = name !== account.name || type !== account.type;
  const openingBalance = params.openingBalance != null &&
    params.openingBalance.minorUnits !== account.initialBalance.minorUnits
    ? { minorUnits: params.openingBalance.minorUnits, currency: params.openingBalance.currency }
    : null;

  const now = nowMs();
  await appendEvents([
    ...(detailsChanged ? [{
      id: uuid(),
      timestamp: now,
      type: "account_updated" as const,
      entityId: params.accountId,
      payload: { accountId: params.accountId, name, type },
      masterKey: params.masterKey,
      expectedLastEventId: snapshot.asOfEventId,
    }] : []),
    ...(openingBalance != null ? [{
      id: uuid(),
      timestamp: now,
      type: "account_opening_balance_corrected" as const,
      entityId: params.accountId,
      payload: { accountId: params.accountId, openingBalance },
      masterKey: params.masterKey,
      expectedLastEventId: snapshot.asOfEventId,
    }] : []),
  ]);

  return { detailsChanged, openingBalance };
}

export type ArchiveAccountParams = {
  accountId: string;
  masterKey: MasterKey;
};

/**
 * Refusal to archive an account that holds money from real movements: archiving it would make that
 * money vanish from the totals, so it must be moved out (or brought back to zero) first. The UI
 * tells this case apart from other failures to say what to do.
 */
export class AccountNotEmptyError extends ValidationError {
  constructor() {
    super([{ field: "accountId", message: "Account balance must be zero before archiving" }]);
    this.name = "AccountNotEmptyError";
  }
}

export async function archiveAccount(params: ArchiveAccountParams): Promise<void> {
  const snapshot = await getSnapshot(params.masterKey);
  const account = snapshot.accounts.find((a) => a.id === params.accountId);

  if (!params.accountId || params.accountId.trim().length === 0) {
    throw new ValidationError([{ field: "accountId", message: "Account id is required" }]);
  }
  if (account == null || !account.isActive) {
    throw new ValidationError([{ field: "accountId", message: "Account not found (INV-EVT-03)" }]);
  }
  // A zero balance needs no history check; otherwise only an account nothing has moved on (its
  // opening balance was a setup mistake) may go. Same rule as the projection, so the event applies.
  if (account.balance.minorUnits !== 0) {
    const transactions = await readTransactionsInRange(0, Number.MAX_SAFE_INTEGER, params.masterKey);
    if (!isAccountArchivable(account, transactions, snapshot.transfers)) {
      throw new AccountNotEmptyError();
    }
  }

  await appendEvent({
    id: uuid(),
    timestamp: nowMs(),
    type: "account_archived",
    entityId: params.accountId,
    payload: { accountId: params.accountId },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });
}
