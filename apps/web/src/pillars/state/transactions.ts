import type { MasterKey } from "@/crypto/envelope.ts";
import { appendEvent } from "@/domain/eventStore.ts";
import type { MoneyDTO } from "@/domain/financialState.ts";
import { getSnapshot, readTransactionsInRange } from "@/domain/financialState.ts";
import { ValidationError, type ValidationErrorDetail, nowMs, uuid, validateMoney, validateSafeResult } from "./validation.ts";

export function applyTransactionAmount(
  balance: number,
  amount: number,
  direction: "income" | "expense"
): number {
  return direction === "income" ? balance + amount : balance - amount;
}

function reverseTransactionAmount(
  balance: number,
  amount: number,
  direction: "income" | "expense"
): number {
  return direction === "income" ? balance - amount : balance + amount;
}

export type RecordTransactionParams = {
  accountId: string;
  categoryId: string;
  amount: MoneyDTO;
  direction: "income" | "expense";
  note?: string;
  tags?: string[];
  merchant?: string;
  /** When the money movement actually happened; defaults to now. Must not be in the future. */
  occurredAt?: number;
  masterKey: MasterKey;
};

export async function recordTransaction(
  params: RecordTransactionParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);

  const account = snapshot.accounts.find((a) => a.id === params.accountId && a.isActive);
  if (!params.accountId || account == null) {
    errors.push({ field: "accountId", message: "Account not found (INV-EVT-03)" });
  }
  const category = snapshot.categories.find((c) => c.id === params.categoryId && c.isArchived !== true);
  if (!params.categoryId || category == null) {
    errors.push({ field: "categoryId", message: "Category not found (INV-EVT-03)" });
  }
  validateMoney("amount", params.amount, errors, { positive: true });
  if (account != null && params.amount.currency !== account.currency) {
    errors.push({ field: "amount.currency", message: "Must match account currency" });
  }
  if (params.direction !== "income" && params.direction !== "expense") {
    errors.push({ field: "direction", message: "Must be 'income' or 'expense'" });
  }
  if (params.occurredAt != null && (!Number.isSafeInteger(params.occurredAt) || params.occurredAt > nowMs())) {
    errors.push({ field: "occurredAt", message: "Must be a timestamp not in the future" });
  }
  if (account != null && Number.isSafeInteger(params.amount.minorUnits)) {
    validateSafeResult(
      "amount",
      applyTransactionAmount(account.balance.minorUnits, params.amount.minorUnits, params.direction),
      errors,
    );
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "transaction_created",
    entityId: params.accountId,
    payload: {
      accountId: params.accountId,
      categoryId: params.categoryId,
      amount: params.amount,
      direction: params.direction,
      note: params.note ?? null,
      tags: params.tags ?? [],
      merchant: params.merchant ?? null,
      ...(params.occurredAt != null ? { occurredAt: params.occurredAt } : {}),
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });

  return id;
}

export type UpdateTransactionParams = {
  originalEventId: string;
  accountId: string;
  categoryId: string;
  amount: MoneyDTO;
  direction: "income" | "expense";
  note?: string;
  tags?: string[];
  merchant?: string;
  masterKey: MasterKey;
};

export async function updateTransaction(
  params: UpdateTransactionParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);
  const existingTransaction = params.originalEventId.trim().length > 0
    ? (await readTransactionsInRange(0, Number.MAX_SAFE_INTEGER, params.masterKey))
      .find((transaction) => transaction.id === params.originalEventId)
    : undefined;
  const account = snapshot.accounts.find((a) => a.id === params.accountId && a.isActive);
  const category = snapshot.categories.find((c) => c.id === params.categoryId && c.isArchived !== true);
  const originalAccount = existingTransaction == null
    ? undefined
    : snapshot.accounts.find((candidate) => candidate.id === existingTransaction.accountId);

  if (!params.originalEventId || params.originalEventId.trim().length === 0) {
    errors.push({ field: "originalEventId", message: "Transaction id is required" });
  } else if (existingTransaction == null) {
    errors.push({ field: "originalEventId", message: "Transaction not found (INV-EVT-03)" });
  } else if (originalAccount == null || !originalAccount.isActive) {
    errors.push({ field: "originalEventId", message: "Transactions on archived accounts cannot be edited" });
  }
  if (account == null) {
    errors.push({ field: "accountId", message: "Account not found (INV-EVT-03)" });
  }
  if (category == null) {
    errors.push({ field: "categoryId", message: "Category not found (INV-EVT-03)" });
  }
  validateMoney("amount", params.amount, errors, { positive: true });
  if (account != null && params.amount.currency !== account.currency) {
    errors.push({ field: "amount.currency", message: "Must match account currency" });
  }
  if (params.direction !== "income" && params.direction !== "expense") {
    errors.push({ field: "direction", message: "Must be 'income' or 'expense'" });
  }
  if (
    existingTransaction != null && originalAccount != null && originalAccount.isActive &&
    account != null && Number.isSafeInteger(params.amount.minorUnits)
  ) {
    const restoredOriginalBalance = reverseTransactionAmount(
      originalAccount.balance.minorUnits,
      existingTransaction.amount.minorUnits,
      existingTransaction.direction,
    );
    validateSafeResult("originalEventId", restoredOriginalBalance, errors);
    const targetBalance = originalAccount.id === account.id
      ? restoredOriginalBalance
      : account.balance.minorUnits;
    validateSafeResult(
      "amount",
      applyTransactionAmount(targetBalance, params.amount.minorUnits, params.direction),
      errors,
    );
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "transaction_updated",
    entityId: params.accountId,
    payload: {
      originalEventId: params.originalEventId,
      accountId: params.accountId,
      categoryId: params.categoryId,
      amount: params.amount,
      direction: params.direction,
      note: params.note ?? null,
      tags: params.tags ?? [],
      merchant: params.merchant ?? null,
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });

  return id;
}

export type DeleteTransactionParams = {
  originalEventId: string;
  masterKey: MasterKey;
};

export async function deleteTransaction(
  params: DeleteTransactionParams
): Promise<void> {
  if (!params.originalEventId || params.originalEventId.trim().length === 0) {
    throw new ValidationError([{ field: "originalEventId", message: "Transaction id is required" }]);
  }
  const snapshot = await getSnapshot(params.masterKey);
  const existingTransaction = (await readTransactionsInRange(
    0,
    Number.MAX_SAFE_INTEGER,
    params.masterKey
  )).find((transaction) => transaction.id === params.originalEventId);
  if (existingTransaction == null) {
    throw new ValidationError([{ field: "originalEventId", message: "Transaction not found (INV-EVT-03)" }]);
  }
  const account = snapshot.accounts.find((candidate) => candidate.id === existingTransaction.accountId);
  if (account == null || !account.isActive) {
    throw new ValidationError([{
      field: "originalEventId",
      message: "Transactions on archived accounts cannot be deleted",
    }]);
  }
  const restoredBalance = reverseTransactionAmount(
    account.balance.minorUnits,
    existingTransaction.amount.minorUnits,
    existingTransaction.direction,
  );
  if (!Number.isSafeInteger(restoredBalance)) {
    throw new ValidationError([{
      field: "originalEventId",
      message: "Result exceeds the safe integer range (INV-MON-01)",
    }]);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "transaction_deleted",
    entityId: params.originalEventId,
    payload: {
      originalEventId: params.originalEventId,
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });
}
