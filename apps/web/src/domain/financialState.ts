import type { MasterKey } from "@/crypto/envelope.ts";
import { open, seal } from "@/crypto/envelope.ts";
import type { FinancialEventRecord } from "@/db/schema.ts";
import { db } from "@/db/schema.ts";
import { compareFinancialEvents } from "./eventStore.ts";
import type { FinancialEventPayload, FinancialEventType } from "./eventStore.ts";
import type { CurrencyContext } from "./currencyStore.ts";
import { loadCurrencyContext } from "./currencyStore.ts";
import type { FinancialStateSnapshot } from "./financialStateTypes.ts";
import { type OpeningBalanceCorrection, applyPayload, correctOpeningBalance, createEmptyAccumulator } from "./eventReducer.ts";
import { computeSnapshot } from "./snapshot.ts";

export type {
  MoneyDTO,
  PlannedExpensePriority,
  PlannedExpenseStatus,
  PlannedExpenseState,
  DebtCreditStatus,
  DebtCreditKind,
  DebtCreditState,
  FinancialStateSnapshot,
} from "./financialStateTypes.ts";
export {
  validateDecryptedEventSequence,
} from "./eventReducer.ts";
export {
  computeProjectedOccurrences,
} from "./recurrence.ts";
export {
  type TransactionDisplay,
  readTransactionsInRange,
} from "./transactionReader.ts";

async function decryptPayload(event: FinancialEventRecord, masterKey: MasterKey): Promise<FinancialEventPayload> {
  const plaintext = await open({ ciphertext: event.ciphertext, iv: event.iv }, masterKey);
  try {
    return JSON.parse(new TextDecoder().decode(plaintext)) as FinancialEventPayload;
  } finally {
    plaintext.fill(0);
  }
}

export async function replayFromInception(
  events: FinancialEventRecord[],
  masterKey: MasterKey,
  asOfTimestamp?: number,
  currencyContext?: CurrencyContext,
  laterCorrections: FinancialEventRecord[] = []
): Promise<FinancialStateSnapshot> {
  const acc = createEmptyAccumulator();
  const sortedEvents = [...events].sort(compareFinancialEvents);

  for (const event of sortedEvents) {
    applyPayload(acc, event.type as FinancialEventType, await decryptPayload(event, masterKey), event.id, event.timestamp);
  }

  // An opening-balance correction fixes a setup mistake, so it holds from the account's creation:
  // a past month shows the corrected balance too. It applies only to accounts open at that date.
  for (const event of [...laterCorrections].sort(compareFinancialEvents)) {
    const correction = (await decryptPayload(event, masterKey)) as unknown as OpeningBalanceCorrection;
    const account = acc.accounts.get(correction.accountId);
    if (account == null || !account.isActive || account.currency !== correction.openingBalance.currency) continue;
    correctOpeningBalance(account, correction.openingBalance);
  }

  const lastEvent = sortedEvents[sortedEvents.length - 1];

  return computeSnapshot(
    acc,
    lastEvent?.id ?? "none",
    asOfTimestamp ?? lastEvent?.timestamp ?? Date.now(),
    currencyContext
  );
}

export async function replayUpTo(
  targetTimestamp: number,
  masterKey: MasterKey
): Promise<FinancialStateSnapshot> {
  const events = await db.financialEvents
    .where("timestamp")
    .belowOrEqual(targetTimestamp)
    .sortBy("timestamp");
  const laterCorrections = await db.financialEvents
    .where("[type+timestamp]")
    .between(["account_opening_balance_corrected", targetTimestamp], ["account_opening_balance_corrected", Infinity], false, true)
    .toArray();
  const currencyContext = await loadCurrencyContext(masterKey, "");
  return replayFromInception(events, masterKey, targetTimestamp, currencyContext, laterCorrections);
}

export async function isSnapshotFresh(
  snapshot: FinancialStateSnapshot,
  expectedCurrencyContextId?: string
): Promise<boolean> {
  if (snapshot.version !== 4) return false;
  // What is due, late or next is worked out from this date: yesterday's answer is not today's.
  if (snapshot.asOfTimestamp < new Date().setHours(0, 0, 0, 0)) return false;
  const lastByTimestamp = await db.financialEvents
    .orderBy("timestamp")
    .last();

  const now = Date.now();
  if (!lastByTimestamp) {
    return (
      snapshot.asOfEventId === "none" &&
      (expectedCurrencyContextId == null || snapshot.currencyContextId === expectedCurrencyContextId) &&
      now >= snapshot.periodStart &&
      now <= snapshot.periodEnd
    );
  }

  const sameTimestampEvents = await db.financialEvents
    .where("timestamp")
    .equals(lastByTimestamp.timestamp)
    .toArray();
  const lastEvent = sameTimestampEvents.sort(compareFinancialEvents).at(-1);

  return (
    snapshot.asOfEventId === lastEvent?.id &&
    (expectedCurrencyContextId == null || snapshot.currencyContextId === expectedCurrencyContextId) &&
    now >= snapshot.periodStart &&
    now <= snapshot.periodEnd
  );
}

export async function getSnapshot(
  masterKey: MasterKey
): Promise<FinancialStateSnapshot> {
  const currencyContext = await loadCurrencyContext(masterKey, "");
  const cached = await db.financialStateSnapshot.get("current");

  if (cached) {
    let parsedSnapshot: unknown = null;
    try {
      const snapshotPlaintext = await open(
        { ciphertext: cached.ciphertext, iv: cached.iv },
        masterKey
      );
      try {
        try {
          parsedSnapshot = JSON.parse(new TextDecoder().decode(snapshotPlaintext)) as unknown;
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
      } finally {
        snapshotPlaintext.fill(0);
      }
    } catch {
      // The snapshot is a disposable projection. A truncated or stale encrypted
      // cache must never prevent replaying the healthy encrypted event journal.
      parsedSnapshot = null;
    }

    if (
      parsedSnapshot != null &&
      typeof parsedSnapshot === "object" &&
      (parsedSnapshot as { version?: unknown }).version === 4
    ) {
      const snapshot = parsedSnapshot as FinancialStateSnapshot;
      const cachedBaseCurrency = snapshot.baseCurrency ?? snapshot.totalBalance.currency;
      const rateFingerprintIndex = currencyContext.fingerprint.indexOf("|");
      const rateFingerprint = rateFingerprintIndex >= 0
        ? currencyContext.fingerprint.slice(rateFingerprintIndex)
        : "";
      const expectedCurrencyContextId = currencyContext.baseCurrency
        ? currencyContext.fingerprint
        : `${cachedBaseCurrency}${rateFingerprint}`;
      const fresh = await isSnapshotFresh(snapshot, expectedCurrencyContextId);
      if (fresh) {
        return snapshot;
      }
    }
  }

  const events = await db.financialEvents.orderBy("timestamp").toArray();
  const snapshot = await replayFromInception(events, masterKey, Date.now(), currencyContext);
  await persistSnapshot(snapshot, masterKey);

  return snapshot;
}

export async function persistSnapshot(
  snapshot: FinancialStateSnapshot,
  masterKey: MasterKey
): Promise<void> {
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));
  let ciphertext: Uint8Array;
  let iv: Uint8Array;
  try {
    ({ ciphertext, iv } = await seal(plaintext, masterKey));
  } finally {
    plaintext.fill(0);
  }

  await db.financialStateSnapshot.put({
    id: "current",
    asOfEventId: snapshot.asOfEventId,
    asOfTimestamp: snapshot.asOfTimestamp,
    ciphertext,
    iv,
  });
}
