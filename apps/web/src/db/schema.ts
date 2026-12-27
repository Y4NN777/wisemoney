/**
 * The database on the device (data-model.md §A.2, INV-PERS-02, INV-EVT-01, INV-MON-01).
 * Readable: ids, dates, types and the other index keys. Encrypted: amounts, notes, names, rates, keys.
 */

import Dexie, { type Table } from "dexie";

type EncryptedRecord = {
  ciphertext: Uint8Array;
  iv: Uint8Array;
};

/** The source of truth, append-only (INV-EVT-01). */
export type FinancialEventRecord = EncryptedRecord & {
  id: string;         // UUID PK — plaintext
  timestamp: number;  // Unix ms UTC — plaintext, indexed
  type: string;       // event type enum — plaintext, indexed
  entityId: string;   // primary referenced entity id — plaintext, indexed
};

/**
 * One record, "current": a cache of the event log. When asOfEventId is not the last event, the log is replayed
 * first (INV-EVT-02).
 */
type FinancialStateSnapshotRecord = EncryptedRecord & {
  id: string;             // singleton key "current" — plaintext PK
  asOfEventId: string;    // last incorporated event id — plaintext (integrity check)
  asOfTimestamp: number;  // Unix ms — plaintext
};

/**
 * The rate is a decimal string, never a float (INV-MON-01), read from here and never from the network
 * (INV-MON-03).
 */
export type FxRateRecord = EncryptedRecord & {
  id: string;             // composite "BASE/QUOTE" — plaintext PK
  baseCurrency: string;   // ISO-4217 — plaintext, indexed
  quoteCurrency: string;  // ISO-4217 — plaintext, indexed
  lastUpdated: number;    // Unix ms — plaintext, indexed (staleness display, INV-MON-03)
};

/**
 * One record, "primary". Salt and parameters are readable on purpose: they are public, the passphrase is the
 * secret (INV-KEY-03).
 */
export type KeyMetaRecord = {
  id: string;                        // "primary" — plaintext PK
  argon2idSalt: Uint8Array;          // KDF salt — plaintext
  argon2idParams: {                  // plaintext
    memory: number;
    iterations: number;
    parallelism: number;
  };
  webAuthnHandle: Uint8Array | null; // credential handle — plaintext opaque id
  wrappedKey: Uint8Array | null;     // AES-GCM ciphertext of wrapped master key (INV-KEY-03)
  wrappedIv: Uint8Array | null;      // nonce for wrappedKey seal (null when WebAuthn not configured)
  verificationToken: Uint8Array;     // AES-GCM ciphertext of known constant
  verificationIv: Uint8Array;        // nonce for verificationToken
  // Absent until used (ADR-0019), not indexed, so no schema version of their own.
  phraseWrappedKey?: Uint8Array;     // master key wrapped by the passphrase, once it has been changed
  phraseWrappedIv?: Uint8Array;
  recoveryWrappedKey?: Uint8Array;   // master key wrapped by the recovery key
  recoveryWrappedIv?: Uint8Array;
};

/** The user's own provider keys: sealed here, sent only to that provider (INV-KEY-02/03). */
export type BYOProviderKeyRecord = EncryptedRecord & {
  id: string;       // provider identifier — plaintext PK
  provider: string; // human-readable provider name — plaintext
};

/**
 * One record, "primary": the refresh token, sealed, so a stolen device cannot use it without the passphrase
 * (INV-AUTH-06/07, ADR-0012). The access JWT is never here.
 */
export type AuthSessionRecord = {
  id: string;                    // "primary" — plaintext PK
  refreshCiphertext: Uint8Array; // AES-GCM ciphertext of the refresh token bytes
  refreshIv: Uint8Array;         // nonce for refreshCiphertext
};

/** learnConversations — WiseLearn conversations, one sealed record each; only the id is plaintext. */
export type LearnConversationRecord = EncryptedRecord & {
  id: string;
};

/** appSettings — encrypted financial preferences such as the base currency. */
export type AppSettingRecord = EncryptedRecord & {
  id: string;
};

/**
 * The version goes up at every schema change (data-model.md §A.3). 4 indexes the built-in categories; 5 drops the
 * projection stores nothing read; 6 adds the encrypted settings; 7 adds the WiseLearn conversations.
 */
class WiseMoneyDB extends Dexie {
  financialEvents!: Table<FinancialEventRecord, string>;
  financialStateSnapshot!: Table<FinancialStateSnapshotRecord, string>;
  fxRates!: Table<FxRateRecord, string>;
  keyMeta!: Table<KeyMetaRecord, string>;
  byoProviderKeys!: Table<BYOProviderKeyRecord, string>;
  authSession!: Table<AuthSessionRecord, string>;
  appSettings!: Table<AppSettingRecord, string>;
  learnConversations!: Table<LearnConversationRecord, string>;

  constructor() {
    super("WiseMoney");

    // Every version stays declared: Dexie upgrades a space from whichever one it was left at.
    this.version(1).stores({
      financialEvents:
        "id, timestamp, type, entityId, [type+timestamp]",

      accounts:
        "id, currency, isActive",

      transactions:
        "id, timestamp, accountId, categoryId, [accountId+timestamp], [categoryId+timestamp]",

      categories:
        "id, parentId",

      budgets:
        "id, categoryId, periodMonth, [categoryId+periodMonth]",

      goals:
        "id",

      goalContributions:
        "id, goalId, [goalId+timestamp]",

      recurringItems:
        "id, categoryId",

      financialStateSnapshot:
        "id",

      fxRates:
        "id, baseCurrency, quoteCurrency, lastUpdated",

      keyMeta:
        "id",

      byoProviderKeys:
        "id, provider",
    });

    // Version 2: the IV of the wrapped key. Existing records get null, so reads need no special case.
    this.version(2)
      .stores({
        financialEvents:
          "id, timestamp, type, entityId, [type+timestamp]",

        accounts:
          "id, currency, isActive",

        transactions:
          "id, timestamp, accountId, categoryId, [accountId+timestamp], [categoryId+timestamp]",

        categories:
          "id, parentId",

        budgets:
          "id, categoryId, periodMonth, [categoryId+periodMonth]",

        goals:
          "id",

        goalContributions:
          "id, goalId, [goalId+timestamp]",

        recurringItems:
          "id, categoryId",

        financialStateSnapshot:
          "id",

        fxRates:
          "id, baseCurrency, quoteCurrency, lastUpdated",

        keyMeta:
          "id",

        byoProviderKeys:
          "id, provider",
      })
      .upgrade(async (tx) => {
        await tx.table("keyMeta").where("id").equals("primary").modify({
          wrappedIv: null,
        });
      });

    // Version 3: the sealed refresh token (ADR-0012, INV-AUTH-06).
    this.version(3)
      .stores({
        financialEvents:
          "id, timestamp, type, entityId, [type+timestamp]",

        accounts:
          "id, currency, isActive",

        transactions:
          "id, timestamp, accountId, categoryId, [accountId+timestamp], [categoryId+timestamp]",

        categories:
          "id, parentId",

        budgets:
          "id, categoryId, periodMonth, [categoryId+periodMonth]",

        goals:
          "id",

        goalContributions:
          "id, goalId, [goalId+timestamp]",

        recurringItems:
          "id, categoryId",

        financialStateSnapshot:
          "id",

        fxRates:
          "id, baseCurrency, quoteCurrency, lastUpdated",

        keyMeta:
          "id",

        byoProviderKeys:
          "id, provider",

        authSession:
          "id",
      });
    this.version(4)
      .stores({
        financialEvents:
          "id, timestamp, type, entityId, [type+timestamp]",

        accounts:
          "id, currency, isActive",

        transactions:
          "id, timestamp, accountId, categoryId, [accountId+timestamp], [categoryId+timestamp]",

        categories:
          "id, parentId, isSystemDefault",

        budgets:
          "id, categoryId, periodMonth, [categoryId+periodMonth]",

        goals:
          "id",

        goalContributions:
          "id, goalId, [goalId+timestamp]",

        recurringItems:
          "id, categoryId",

        financialStateSnapshot:
          "id",

        fxRates:
          "id, baseCurrency, quoteCurrency, lastUpdated",

        keyMeta:
          "id",

        byoProviderKeys:
          "id, provider",

        authSession:
          "id",
      });

    this.version(5).stores({
      financialEvents:
        "id, timestamp, type, entityId, [type+timestamp]",
      accounts: null,
      transactions: null,
      categories: null,
      budgets: null,
      goals: null,
      goalContributions: null,
      recurringItems: null,
      financialStateSnapshot:
        "id",
      fxRates:
        "id, baseCurrency, quoteCurrency, lastUpdated",
      keyMeta:
        "id",
      byoProviderKeys:
        "id, provider",
      authSession:
        "id",
    });

    this.version(6).stores({
      financialEvents:
        "id, timestamp, type, entityId, [type+timestamp]",
      financialStateSnapshot:
        "id",
      fxRates:
        "id, baseCurrency, quoteCurrency, lastUpdated",
      keyMeta:
        "id",
      byoProviderKeys:
        "id, provider",
      authSession:
        "id",
      appSettings:
        "id",
    });

    // WiseLearn history. Its own store, so restoring a backup (which replaces
    // appSettings) leaves conversations alone. No plaintext date: the list is sorted after decryption.
    this.version(7).stores({
      financialEvents:
        "id, timestamp, type, entityId, [type+timestamp]",
      financialStateSnapshot:
        "id",
      fxRates:
        "id, baseCurrency, quoteCurrency, lastUpdated",
      keyMeta:
        "id",
      byoProviderKeys:
        "id, provider",
      authSession:
        "id",
      appSettings:
        "id",
      learnConversations:
        "id",
    });
  }
}

export const db = new WiseMoneyDB();
