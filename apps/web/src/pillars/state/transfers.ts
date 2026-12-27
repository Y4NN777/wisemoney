import type { MasterKey } from "@/crypto/envelope.ts";
import { appendEvent } from "@/domain/eventStore.ts";
import type { MoneyDTO } from "@/domain/financialState.ts";
import { getSnapshot } from "@/domain/financialState.ts";
import { convertUsingContext, loadCurrencyContext } from "@/domain/currencyStore.ts";
import { ValidationError, type ValidationErrorDetail, nowMs, uuid, validateMoney, validateSafeResult } from "./validation.ts";

export type RecordTransferParams = {
  fromAccountId: string;
  toAccountId: string;
  amount: MoneyDTO;
  note?: string;
  masterKey: MasterKey;
};

export async function recordTransfer(
  params: RecordTransferParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);

  const fromAccount = snapshot.accounts.find((a) => a.id === params.fromAccountId && a.isActive);
  if (!fromAccount) {
    errors.push({ field: "fromAccountId", message: "Source account not found (INV-EVT-03)" });
  }
  const toAccount = snapshot.accounts.find((a) => a.id === params.toAccountId && a.isActive);
  if (!toAccount) {
    errors.push({ field: "toAccountId", message: "Destination account not found (INV-EVT-03)" });
  }
  if (params.toAccountId === params.fromAccountId) {
    errors.push({ field: "toAccountId", message: "Source and destination must differ" });
  }
  validateMoney("amount", params.amount, errors, { positive: true });
  if (fromAccount != null && params.amount.currency !== fromAccount.currency) {
    errors.push({ field: "amount.currency", message: "Must match source account currency" });
  }
  if (fromAccount != null && Number.isSafeInteger(params.amount.minorUnits)) {
    validateSafeResult("amount", fromAccount.balance.minorUnits - params.amount.minorUnits, errors);
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  let destinationAmount: MoneyDTO | null = null;
  if (fromAccount != null && toAccount != null && fromAccount.currency !== toAccount.currency) {
    const currencyContext = await loadCurrencyContext(params.masterKey, snapshot.baseCurrency);
    destinationAmount = convertUsingContext(params.amount, toAccount.currency, currencyContext);
    if (destinationAmount == null) {
      throw new ValidationError([{ field: "exchangeRate", message: `Missing exchange rate from ${fromAccount.currency} to ${toAccount.currency}` }]);
    }
  }
  if (toAccount != null) {
    const creditedAmount = destinationAmount ?? params.amount;
    validateSafeResult("destinationAmount", toAccount.balance.minorUnits + creditedAmount.minorUnits, errors);
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "transfer_created",
    entityId: params.fromAccountId,
    payload: {
      fromAccountId: params.fromAccountId,
      toAccountId: params.toAccountId,
      externalDestination: null,
      amount: params.amount,
      ...(destinationAmount == null ? {} : { destinationAmount }),
      note: params.note ?? null,
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });

  return id;
}
