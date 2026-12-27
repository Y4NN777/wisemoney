/**
 * Dexie is replaced by a minimal fake: IndexedDB does not exist in Node and fake-indexeddb is not a vetted
 * dependency.
 * WebAuthn needs a browser: scripts/webauthn-smoke.mjs covers it with Chrome's virtual authenticator.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { KeyMetaRecord, BYOProviderKeyRecord } from "@/db/schema.ts";

const { fakeKeyMeta, fakeByoProviderKeys } = vi.hoisted(() => {
  type AnyRecord = { id: string };

  class FakeTable<T extends AnyRecord> {
    private store = new Map<string, T>();

    get(id: string): Promise<T | undefined> {
      return Promise.resolve(this.store.get(id));
    }

    put(record: T): Promise<string> {
      this.store.set(record.id, record);
      return Promise.resolve(record.id);
    }

    add(record: T): Promise<string> {
      if (this.store.has(record.id)) return Promise.reject(new Error("already exists"));
      return this.put(record);
    }

    update(id: string, changes: Partial<T>): Promise<number> {
      const record = this.store.get(id);
      if (record == null) return Promise.resolve(0);
      this.store.set(id, { ...record, ...changes });
      return Promise.resolve(1);
    }

    clear(): void {
      this.store.clear();
    }
  }

  return {
    fakeKeyMeta: new FakeTable<KeyMetaRecord>(),
    fakeByoProviderKeys: new FakeTable<BYOProviderKeyRecord>(),
  };
});

vi.mock("@/db/schema.ts", () => ({
  db: {
    keyMeta: fakeKeyMeta,
    byoProviderKeys: fakeByoProviderKeys,
    transaction: (_mode: string, _table: unknown, run: () => Promise<unknown>) => run(),
  },
}));

import {
  deriveMasterKey,
  setupMasterKey,
  storeBYOKey,
  decryptBYOKey,
  verifyPassphrase,
  DEFAULT_ARGON2ID_PARAMS,
  wrapMasterKeyWithWebAuthn,
  unwrapMasterKeyWithWebAuthn,
  enableWebAuthnUnlock,
  disableWebAuthnUnlock,
  hasWebAuthnUnlock,
} from "./keyManagement.ts";

/** Far below what a real space uses, so the suite stays fast. */
const TEST_PARAMS = {
  memory: 1024,   // 1 MiB — below production minimum, acceptable for tests only
  iterations: 1,
  parallelism: 1,
};

beforeEach(() => {
  fakeKeyMeta.clear();
  fakeByoProviderKeys.clear();
});

describe("deriveMasterKey", () => {
  it("generates a fresh 16-byte salt when salt is null", async () => {
    const { salt } = await deriveMasterKey("pass", TEST_PARAMS, null);
    expect(salt).toHaveLength(16);
  });

  it("is deterministic: same passphrase + salt + params produce a key that round-trips", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const plaintext = new TextEncoder().encode("determinism check");

    const { masterKey: key1 } = await deriveMasterKey("mypass", TEST_PARAMS, salt);
    const { masterKey: key2 } = await deriveMasterKey("mypass", TEST_PARAMS, salt);

    const { seal, open } = await import("./envelope.ts");
    const envelope = await seal(plaintext, key1);
    const recovered = await open(envelope, key2);

    expect(recovered).toEqual(plaintext);
  });

  it("different salts produce different keys", async () => {
    const salt1 = crypto.getRandomValues(new Uint8Array(16));
    const salt2 = crypto.getRandomValues(new Uint8Array(16));
    const plaintext = new TextEncoder().encode("diverge check");

    const { masterKey: keyA } = await deriveMasterKey("mypass", TEST_PARAMS, salt1);
    const { masterKey: keyB } = await deriveMasterKey("mypass", TEST_PARAMS, salt2);

    const { seal, open } = await import("./envelope.ts");
    const envelope = await seal(plaintext, keyA);

    await expect(open(envelope, keyB)).rejects.toThrow();
  });

  it("different passphrases produce different keys", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const plaintext = new TextEncoder().encode("diverge passphrase");

    const { masterKey: keyA } = await deriveMasterKey("passA", TEST_PARAMS, salt);
    const { masterKey: keyB } = await deriveMasterKey("passB", TEST_PARAMS, salt);

    const { seal, open } = await import("./envelope.ts");
    const envelope = await seal(plaintext, keyA);

    await expect(open(envelope, keyB)).rejects.toThrow();
  });

  it("returns the provided salt unchanged when supplied", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const { salt: returnedSalt } = await deriveMasterKey("pass", TEST_PARAMS, salt);

    expect(returnedSalt).toEqual(salt);
  });

  it("returns the provided params", async () => {
    const { params } = await deriveMasterKey("pass", TEST_PARAMS, null);
    expect(params).toEqual(TEST_PARAMS);
  });
});

describe("DEFAULT_ARGON2ID_PARAMS", () => {
  it("meets minimum memory requirement (≥ 65536 KiB)", () => {
    expect(DEFAULT_ARGON2ID_PARAMS.memory).toBeGreaterThanOrEqual(65_536);
  });

  it("meets minimum iterations requirement (≥ 3)", () => {
    expect(DEFAULT_ARGON2ID_PARAMS.iterations).toBeGreaterThanOrEqual(3);
  });

  it("has a positive parallelism value", () => {
    expect(DEFAULT_ARGON2ID_PARAMS.parallelism).toBeGreaterThanOrEqual(1);
  });
});

describe("setupMasterKey / verifyPassphrase", () => {
  it("setupMasterKey persists keyMeta and verifyPassphrase returns true for the correct passphrase", async () => {
    await setupMasterKey("correct-horse-battery-staple", TEST_PARAMS);

    const result = await verifyPassphrase("correct-horse-battery-staple");
    expect(result).toBe(true);
  });

  it("verifyPassphrase returns false for the wrong passphrase", async () => {
    await setupMasterKey("correct-horse-battery-staple", TEST_PARAMS);

    const result = await verifyPassphrase("wrong-passphrase");
    expect(result).toBe(false);
  });

  it("verifyPassphrase throws when keyMeta has not been initialised", async () => {
    await expect(verifyPassphrase("any")).rejects.toThrow(
      "keyMeta not initialised"
    );
  });

  it("setupMasterKey returns a MasterKey that can be used for seal/open", async () => {
    const masterKey = await setupMasterKey("test-passphrase", TEST_PARAMS);
    const { seal, open } = await import("./envelope.ts");

    const plaintext = new TextEncoder().encode("round-trip via setupMasterKey");
    const envelope = await seal(plaintext, masterKey);
    const recovered = await open(envelope, masterKey);

    expect(recovered).toEqual(plaintext);
  });
});

describe("storeBYOKey / decryptBYOKey", () => {
  async function makeKey() {
    const { masterKey } = await deriveMasterKey("byotest", TEST_PARAMS, null);
    return masterKey;
  }

  it("round-trips an API key", async () => {
    const masterKey = await makeKey();
    await storeBYOKey("openai", "sk-test-1234567890abcdef", masterKey);

    const recovered = await decryptBYOKey("openai", masterKey);
    expect(recovered).toBe("sk-test-1234567890abcdef");
  });

  it("round-trips an empty API key string", async () => {
    const masterKey = await makeKey();
    await storeBYOKey("gemini", "", masterKey);

    const recovered = await decryptBYOKey("gemini", masterKey);
    expect(recovered).toBe("");
  });

  it("throws when provider id is not found", async () => {
    const masterKey = await makeKey();

    await expect(decryptBYOKey("nonexistent", masterKey)).rejects.toThrow(
      'no BYO key stored for provider "nonexistent"'
    );
  });

  it("fails to decrypt with the wrong key", async () => {
    const masterKey1 = await makeKey();
    const { masterKey: masterKey2 } = await deriveMasterKey(
      "different",
      TEST_PARAMS,
      null
    );

    await storeBYOKey("openai", "sk-secret", masterKey1);

    await expect(decryptBYOKey("openai", masterKey2)).rejects.toThrow();
  });

  it("stores the provider id as both id and provider fields", async () => {
    const masterKey = await makeKey();
    await storeBYOKey("nvidia", "key123", masterKey);

    const record = await fakeByoProviderKeys.get("nvidia");
    expect(record?.id).toBe("nvidia");
    expect(record?.provider).toBe("nvidia");
  });
});

describe("storeBYOKey opacity (INV-KEY-02)", () => {
  it("ciphertext stored for a BYO credential does not equal the plaintext encoding", async () => {
    const { masterKey } = await deriveMasterKey("byotest-f7", TEST_PARAMS, null);
    const fixture = "opacity-fixture-f7-xyzzy";
    await storeBYOKey("openai", fixture, masterKey);

    const record = await fakeByoProviderKeys.get("openai");
    if (record == null) throw new Error("record not found — test setup failure");

    const plaintextBytes = new TextEncoder().encode(fixture);
    const bytesMatch =
      record.ciphertext.byteLength === plaintextBytes.byteLength &&
      record.ciphertext.every((b, i) => b === plaintextBytes[i]);

    expect(bytesMatch).toBe(false);
  });
});

describe("createWebAuthnCredential", () => {
  it("returns the raw credential id when PRF is enabled", async () => {
    class FakePublicKeyCredential {
      rawId = new Uint8Array([1, 2, 3]).buffer;
      getClientExtensionResults() { return { prf: { enabled: true } }; }
    }
    vi.stubGlobal("PublicKeyCredential", FakePublicKeyCredential);
    vi.stubGlobal("navigator", {
      credentials: { create: vi.fn().mockResolvedValue(new FakePublicKeyCredential()) },
    });
    const { createWebAuthnCredential } = await import("./keyManagement.ts");

    await expect(createWebAuthnCredential()).resolves.toEqual(new Uint8Array([1, 2, 3]));
    vi.unstubAllGlobals();
  });

  it("rejects authenticators that do not expose PRF", async () => {
    class FakePublicKeyCredential {
      rawId = new ArrayBuffer(3);
      getClientExtensionResults() { return {}; }
    }
    vi.stubGlobal("PublicKeyCredential", FakePublicKeyCredential);
    vi.stubGlobal("navigator", {
      credentials: { create: vi.fn().mockResolvedValue(new FakePublicKeyCredential()) },
    });
    const { createWebAuthnCredential } = await import("./keyManagement.ts");

    await expect(createWebAuthnCredential()).rejects.toThrow(/does not support the PRF extension/);
    vi.unstubAllGlobals();
  });
});

describe("DEFAULT_ARGON2ID_PARAMS round-trip (slow)", () => {
  it(
    "F8: deriveMasterKey with DEFAULT_ARGON2ID_PARAMS completes and produces " +
      "a working round-trip key (confirms hash-wasm accepts production params)",
    async () => {
      // The real parameters: 300 to 800 ms.
      const plaintext = new TextEncoder().encode("production-params-round-trip");

      const { masterKey } = await deriveMasterKey(
        "production-strength-passphrase",
        DEFAULT_ARGON2ID_PARAMS,
        null
      );

      const { seal, open } = await import("./envelope.ts");
      const envelope = await seal(plaintext, masterKey);
      const recovered = await open(envelope, masterKey);

      expect(recovered).toEqual(plaintext);
    },
    // 30 s: CI machines derive slowly.
    30_000
  );
});

describe("enableWebAuthnUnlock / disableWebAuthnUnlock", () => {
  const passphrase = "device-unlock-passphrase";

  it("rejects an incorrect passphrase without touching keyMeta", async () => {
    await setupMasterKey(passphrase, TEST_PARAMS);
    const before = await fakeKeyMeta.get("primary");

    await expect(enableWebAuthnUnlock("wrong")).rejects.toThrow(/incorrect passphrase/);
    expect(await fakeKeyMeta.get("primary")).toEqual(before);
    expect(await hasWebAuthnUnlock()).toBe(false);
  });

  it("leaves passphrase-only unlock intact when the authenticator wrap fails", async () => {
    await setupMasterKey(passphrase, TEST_PARAMS);
    class FakePublicKeyCredential {
      rawId = new Uint8Array([9, 9, 9]).buffer;
      getClientExtensionResults() { return { prf: { enabled: true } }; }
    }
    vi.stubGlobal("PublicKeyCredential", FakePublicKeyCredential);
    vi.stubGlobal("navigator", {
      credentials: { create: vi.fn().mockResolvedValue(new FakePublicKeyCredential()) },
    });
    try {
      await expect(enableWebAuthnUnlock(passphrase)).rejects.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
    const meta = await fakeKeyMeta.get("primary");
    expect(meta?.webAuthnHandle).toBeNull();
    expect(meta?.wrappedKey).toBeNull();
    expect(await verifyPassphrase(passphrase)).toBe(true);
  });

  it("disableWebAuthnUnlock clears the wrapped key and keeps the passphrase path", async () => {
    await setupMasterKey(passphrase, TEST_PARAMS);
    const meta = (await fakeKeyMeta.get("primary"))!;
    await fakeKeyMeta.put({
      ...meta,
      webAuthnHandle: new Uint8Array([1]),
      wrappedKey: new Uint8Array([2]),
      wrappedIv: new Uint8Array([3]),
    });
    expect(await hasWebAuthnUnlock()).toBe(true);

    await disableWebAuthnUnlock();

    const after = await fakeKeyMeta.get("primary");
    expect(after?.webAuthnHandle).toBeNull();
    expect(after?.wrappedKey).toBeNull();
    expect(after?.wrappedIv).toBeNull();
    expect(await hasWebAuthnUnlock()).toBe(false);
    expect(await verifyPassphrase(passphrase)).toBe(true);
  });
});

describe("wrapMasterKeyWithWebAuthn / unwrapMasterKeyWithWebAuthn", () => {
  it("wrapMasterKeyWithWebAuthn throws clearly in a non-browser environment", async () => {
    const rawBytes = crypto.getRandomValues(new Uint8Array(32));
    const credentialId = crypto.getRandomValues(new Uint8Array(32));

    await expect(
      wrapMasterKeyWithWebAuthn(rawBytes, credentialId)
    ).rejects.toThrow();
    expect(rawBytes.every((byte) => byte === 0)).toBe(true);
  });

  it("unwrapMasterKeyWithWebAuthn throws clearly in a non-browser environment", async () => {
    const handle = crypto.getRandomValues(new Uint8Array(32));
    const wrapped = crypto.getRandomValues(new Uint8Array(64));
    const wrappedIv = crypto.getRandomValues(new Uint8Array(12));

    await expect(
      unwrapMasterKeyWithWebAuthn(handle, wrapped, wrappedIv)
    ).rejects.toThrow();
  });
});
