import type { MasterKey } from "@/crypto/envelope.ts";
import { appendEvent, appendEvents } from "@/domain/eventStore.ts";
import type { MoneyDTO } from "@/domain/financialState.ts";
import { getSnapshot } from "@/domain/financialState.ts";
import { REFUSAL, ValidationError, type ValidationErrorDetail, nowMs, uuid, validateMoney, validateSafeResult } from "./validation.ts";
import { applyTransactionAmount } from "./transactions.ts";

function isSameLocalDay(left: number, right: number): boolean {
  const a = new Date(left);
  const b = new Date(right);
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

export type CreateRecurringItemParams = {
  categoryId: string;
  label: string;
  amount: MoneyDTO;
  direction: "income" | "expense";
  frequency: "weekly" | "monthly" | "yearly";
  startDate: number;
  masterKey: MasterKey;
};

export async function createRecurringItem(
  params: CreateRecurringItemParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);

  const category = snapshot.categories.find((c) => c.id === params.categoryId && c.isArchived !== true);
  if (!category) {
    errors.push({ field: "categoryId", message: "Category not found (INV-EVT-03)" });
  }
  if (!params.label || params.label.trim().length === 0) {
    errors.push({ field: "label", message: "Label is required" });
  }
  validateMoney("amount", params.amount, errors, { positive: true });
  if (params.direction !== "income" && params.direction !== "expense") {
    errors.push({ field: "direction", message: "Must be 'income' or 'expense'" });
  }
  if (!["weekly", "monthly", "yearly"].includes(params.frequency)) {
    errors.push({ field: "frequency", message: "Must be weekly, monthly, or yearly" });
  }
  if (!Number.isSafeInteger(params.startDate)) {
    errors.push({ field: "startDate", message: "Must be a Unix timestamp in milliseconds" });
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "recurring_item_created",
    entityId: id,
    payload: {
      categoryId: params.categoryId,
      label: params.label.trim(),
      amount: params.amount,
      direction: params.direction,
      frequency: params.frequency,
      startDate: params.startDate,
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });

  return id;
}

export type ArchiveRecurringItemParams = {
  itemId: string;
  masterKey: MasterKey;
};

export async function archiveRecurringItem(params: ArchiveRecurringItemParams): Promise<void> {
  const snapshot = await getSnapshot(params.masterKey);
  const item = snapshot.recurringItems.find((candidate) => candidate.id === params.itemId && !candidate.isArchived);
  if (item == null) {
    throw new ValidationError([{ field: "itemId", message: "Recurring item not found (INV-EVT-03)" }]);
  }

  await appendEvent({
    id: uuid(),
    timestamp: nowMs(),
    type: "recurring_item_archived",
    entityId: params.itemId,
    payload: { itemId: params.itemId },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });
}

export type RealiseRecurringOccurrenceParams = {
  itemId: string;
  accountId: string;
  categoryId: string;
  amount: MoneyDTO;
  direction: "income" | "expense";
  label?: string;
  date?: number;
  masterKey: MasterKey;
};

export async function realiseRecurringOccurrence(
  params: RealiseRecurringOccurrenceParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);
  const item = snapshot.recurringItems.find((r) => r.id === params.itemId && !r.isArchived);
  const account = snapshot.accounts.find((a) => a.id === params.accountId && a.isActive);
  const category = snapshot.categories.find((c) => c.id === params.categoryId && c.isArchived !== true);

  if (item == null) {
    errors.push({ field: "itemId", message: "Recurring item not found (INV-EVT-03)" });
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
  if (
    item != null &&
    (params.amount.currency !== item.amount.currency ||
      params.amount.minorUnits !== item.amount.minorUnits)
  ) {
    errors.push({ field: "amount", message: "Must match recurring item amount" });
  }
  if (item != null && params.categoryId !== item.categoryId) {
    errors.push({ field: "categoryId", message: "Must match recurring item category" });
  }
  if (item != null && params.direction !== item.direction) {
    errors.push({ field: "direction", message: "Must match recurring item direction" });
  }
  const realisationDate = params.date ?? nowMs();
  if (item?.lastRealised != null && isSameLocalDay(item.lastRealised, realisationDate)) {
    errors.push({ field: "date", message: REFUSAL.recurringAlreadyRealisedToday });
  }
  if (params.direction !== "income" && params.direction !== "expense") {
    errors.push({ field: "direction", message: "Must be 'income' or 'expense'" });
  }
  if (account != null && Number.isSafeInteger(params.amount.minorUnits)) {
    validateSafeResult(
      "amount",
      applyTransactionAmount(account.balance.minorUnits, params.amount.minorUnits, params.direction),
      errors,
    );
  }
  if (params.date != null && !Number.isSafeInteger(params.date)) {
    errors.push({ field: "date", message: "Must be a Unix timestamp in milliseconds" });
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const realiseId = uuid();
  const txId = uuid();
  const now = realisationDate;

  await appendEvents([
    {
      id: realiseId,
      timestamp: now,
      type: "recurring_item_realised",
      entityId: params.itemId,
      payload: {
        itemId: params.itemId,
        amount: params.amount,
        date: now,
      },
      masterKey: params.masterKey,
      expectedLastEventId: snapshot.asOfEventId,
    },
    {
      id: txId,
      timestamp: now,
      type: "transaction_created",
      entityId: params.accountId,
      payload: {
        accountId: params.accountId,
        categoryId: params.categoryId,
        amount: params.amount,
        direction: params.direction,
        note: params.label != null && params.label !== "" ? `Recurring: ${params.label}` : "Recurring",
        tags: ["recurring"],
        merchant: null,
      },
      masterKey: params.masterKey,
      expectedLastEventId: snapshot.asOfEventId,
    },
  ]);

  return txId;
}
