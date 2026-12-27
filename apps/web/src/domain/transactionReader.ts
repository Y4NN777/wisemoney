import type { MasterKey } from "@/crypto/envelope.ts";
import { open } from "@/crypto/envelope.ts";
import { db } from "@/db/schema.ts";
import { compareFinancialEvents } from "./eventStore.ts";
import type { FinancialEventPayload } from "./eventStore.ts";
import { convertUsingContext, loadCurrencyContext } from "./currencyStore.ts";
import type { MoneyDTO } from "./financialStateTypes.ts";
import { positiveMoney } from "./moneyMath.ts";

export type TransactionDisplay = {
  id: string;
  timestamp: number;
  accountId: string;
  categoryId: string;
  amount: MoneyDTO;
  displayAmount: MoneyDTO | null;
  direction: "income" | "expense";
  note: string;
  tags: string[];
  merchant: string;
};

export async function readTransactionsInRange(
  start: number,
  end: number,
  masterKey: MasterKey
): Promise<TransactionDisplay[]> {
  const transactionTypes = [
    "transaction_created",
    "transaction_updated",
    "transaction_deleted",
  ] as const;
  const eventGroups = await Promise.all(
    transactionTypes.map((type) =>
      db.financialEvents
        .where("[type+timestamp]")
        .between([type, 0], [type, Number.MAX_SAFE_INTEGER], true, true)
        .toArray()
    )
  );
  const events = eventGroups.flat().sort(compareFinancialEvents);
  const transactions = new Map<string, TransactionDisplay>();

  const decryptBatchSize = 32;
  const decoder = new TextDecoder();
  for (let offset = 0; offset < events.length; offset += decryptBatchSize) {
    const batch = events.slice(offset, offset + decryptBatchSize);
    const decodedBatch = await Promise.all(batch.map(async (event) => {
      const plaintext = await open(
        { ciphertext: event.ciphertext, iv: event.iv },
        masterKey
      );
      try {
        return {
          event,
          payload: JSON.parse(decoder.decode(plaintext)) as FinancialEventPayload,
        };
      } finally {
        plaintext.fill(0);
      }
    }));
    for (const { event, payload } of decodedBatch) {
      if (event.type === "transaction_deleted") {
        const deleted = payload as { originalEventId: string };
        transactions.delete(deleted.originalEventId);
        continue;
      }

      const transaction = payload as {
        originalEventId?: string;
        accountId: string;
        categoryId: string;
        amount: MoneyDTO;
        direction: "income" | "expense";
        note?: string | null;
        tags?: string[];
        merchant?: string | null;
        occurredAt?: number;
      };
      const originalEventId = transaction.originalEventId ?? event.id;
      const existing = transactions.get(originalEventId);
      if (event.type === "transaction_updated" && existing == null) continue;

      transactions.set(originalEventId, {
        id: originalEventId,
        timestamp: existing?.timestamp ?? transaction.occurredAt ?? event.timestamp,
        accountId: transaction.accountId,
        categoryId: transaction.categoryId,
        amount: positiveMoney(transaction.amount),
        displayAmount: null,
        direction: transaction.direction,
        note: transaction.note ?? "",
        tags: transaction.tags ?? [],
        merchant: transaction.merchant ?? "",
      });
    }
  }

  const results = [...transactions.values()].filter(
    (transaction) => transaction.timestamp >= start && transaction.timestamp <= end
  );
  const currencyContext = await loadCurrencyContext(masterKey, "");
  const displayCurrency = currencyContext.baseCurrency !== ""
    ? currencyContext.baseCurrency
    : results[0]?.amount.currency ?? "USD";
  for (const transaction of results) {
    transaction.displayAmount = convertUsingContext(
      transaction.amount,
      displayCurrency,
      currencyContext
    );
  }
  results.sort((a, b) => b.timestamp - a.timestamp || b.id.localeCompare(a.id));
  return results;
}
