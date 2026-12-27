import type { MasterKey } from "@/crypto/envelope.ts";
import { setupMasterKey } from "@/crypto/keyManagement.ts";
import { db } from "@/db/schema.ts";
import { BASE_CURRENCY_SETTING_ID, setStoredBaseCurrency } from "@/domain/currencyStore.ts";
import { FIRST_SESSION_SETTING_ID, saveFirstSessionState } from "@/firstSession/firstSession.ts";
import { createAccount } from "@/pillars/state/index.ts";

type NewSpace = {
  passphrase: string;
  currency: string;
  /** The account a fresh space starts with, named in the setup language. */
  accountName: string;
  /** Opens the space; part of the attempt, so a failure here undoes it too. */
  open: (masterKey: MasterKey) => Promise<void>;
};

/**
 * Creates the space on a device that has none, all or nothing. Every attempt derives a new key, so
 * anything a failed one left behind would be unreadable by the next and would break the space.
 */
export async function createSpace({ passphrase, currency, accountName, open }: NewSpace): Promise<void> {
  let accountEventId: string | null = null;
  try {
    const masterKey = await setupMasterKey(passphrase);
    await setStoredBaseCurrency(currency, masterKey);
    // One account from the start, so Home never reads "0 accounts" and the first movement has
    // somewhere to go (onboarding rethink, 2026-09-25).
    accountEventId = await createAccount({ name: accountName, type: "cash", initialBalance: { minorUnits: 0, currency }, masterKey });
    // A new space starts its guided first session; spaces without this record (created before it
    // existed, or restored from an older backup) are never forced through it.
    await saveFirstSessionState({ completed: false, planLater: false }, masterKey);
    await open(masterKey);
  } catch (error) {
    if (accountEventId != null) await db.financialEvents.delete(accountEventId);
    await db.appSettings.bulkDelete([BASE_CURRENCY_SETTING_ID, FIRST_SESSION_SETTING_ID]);
    await db.keyMeta.delete("primary");
    throw error;
  }
}
