/**
 * Keys (ARCHITECTURE §7, INV-KEY-02/03, INV-PERS-02, NFR-SEC-05).
 *
 *   passphrase ──Argon2id──▶ master key ──AES-GCM──▶ every record, and the user's own provider keys
 *   device unlock ──WebAuthn PRF──▶ wrapping key ──▶ master key
 *
 * The master key never changes and data is never encrypted again (ADR-0019). Device unlock and the recovery key
 * each hold a wrapped copy of it, and either can put a new passphrase in place; from then on the passphrase gives
 * the key that unwraps it (phraseWrappedKey). Without one of them, only a backup brings the data back.
 *
 * INV-KEY-03: the master key is never stored unwrapped. Wrapping goes through seal(), so no key is ever
 * extractable.
 */

import { argon2id } from "hash-wasm";
import { startAuthentication } from "@simplewebauthn/browser";
import type { AuthenticationResponseJSON } from "@simplewebauthn/browser";
import { db } from "@/db/schema.ts";
import type { KeyMetaRecord } from "@/db/schema.ts";
import type { MasterKey } from "./envelope.ts";
import { seal, open } from "./envelope.ts";
import { generateRecoveryCode, readRecoveryCode, recoveryWrappingKey } from "./recoveryCode.ts";


type Argon2idParams = {
  /** KiB; at least 65536 (64 MiB, ARCHITECTURE §7). */
  memory: number;
  /** At least 3. */
  iterations: number;
  parallelism: number;
};

/**
 * The minimum allowed (ARCHITECTURE §7, NFR-SEC-05). Stored with each space, so raising them leaves existing
 * spaces readable.
 */
export const DEFAULT_ARGON2ID_PARAMS: Argon2idParams = {
  memory: 65_536,
  iterations: 3,
  parallelism: 1,
};

/** Never change it: every existing space holds this constant, sealed, to recognise its passphrase. */
const VERIFICATION_CONSTANT = new TextEncoder().encode(
  "wisemoney-master-key-verification-v1"
);

/** Never change it: the PRF output, so every device unlock already set up, depends on it. 32 bytes. */
const WEBAUTHN_PRF_APP_SALT: BufferSource = (() => {
  const buf = new Uint8Array(32);
  const src = new TextEncoder().encode("wisemoney-prf-salt-v1");
  buf.set(src);
  return buf;
})();

/** Not an account: the credential only serves to unlock, and never leaves this browser. */
export async function createWebAuthnCredential(): Promise<Uint8Array> {
  if (typeof PublicKeyCredential === "undefined" || navigator.credentials == null) {
    throw new Error("WebAuthn is not supported by this browser");
  }

  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "WiseMoney" },
      user: {
        id: crypto.getRandomValues(new Uint8Array(32)),
        name: "local-vault",
        displayName: "WiseMoney local vault",
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "required",
      },
      timeout: 60_000,
      attestation: "none",
      extensions: {
        prf: { eval: { first: WEBAUTHN_PRF_APP_SALT } },
      },
    },
  });

  if (!(credential instanceof PublicKeyCredential)) {
    throw new Error("WebAuthn credential creation was cancelled");
  }
  const extensionResults = credential.getClientExtensionResults() as {
    prf?: { enabled?: boolean };
  };
  if (extensionResults.prf?.enabled !== true) {
    throw new Error("WebAuthn authenticator does not support the PRF extension");
  }
  return new Uint8Array(credential.rawId.slice(0));
}

function asMasterKey(key: CryptoKey): MasterKey {
  const mk: MasterKey = { _brand: "MasterKey", key };
  return mk;
}

/** Non-extractable, and allowed to encrypt and decrypt only. */
async function importRawAsAesGcm256(raw: Uint8Array): Promise<CryptoKey> {
  // slice(): Web Crypto's types want a plain ArrayBuffer behind the view.
  const normalised: Uint8Array<ArrayBuffer> = raw.slice();
  try {
    return await crypto.subtle.importKey(
      "raw",
      normalised,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  } finally {
    normalised.fill(0);
  }
}

/** Built byte by byte: a credential id can hold 1023 bytes, too many to spread as arguments. */
function credentialIdToBase64Url(id: Uint8Array): string {
  let s = "";
  for (let i = 0; i < id.length; i++) s += String.fromCharCode(id[i] ?? 0);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

/** Some browsers return an ArrayBuffer, others a view; a view may start inside a larger buffer. */
function normalizePrfOutput(raw: ArrayBuffer | Uint8Array): Uint8Array {
  if (raw instanceof Uint8Array) {
    if (raw.byteLength !== 32) {
      throw new Error(
        `normalizePrfOutput: expected 32 bytes, got ${raw.byteLength}`
      );
    }
    return raw.slice(0, 32);
  }

  if (raw.byteLength !== 32) {
    throw new Error(
      `normalizePrfOutput: expected 32 bytes, got ${raw.byteLength}`
    );
  }
  return new Uint8Array(raw);
}

/** The caller must zero the returned bytes. */
async function assertPrfBytes(credentialId: Uint8Array): Promise<Uint8Array> {
  const credentialIdBase64 = credentialIdToBase64Url(credentialId);

  // Nobody verifies this challenge: there is no server. WebAuthn requires one.
  const challengeBytes = crypto.getRandomValues(new Uint8Array(32));
  let challengeStr = "";
  for (let i = 0; i < challengeBytes.length; i++) {
    challengeStr += String.fromCharCode(challengeBytes[i] ?? 0);
  }

  let authResponse: AuthenticationResponseJSON;
  try {
    authResponse = await startAuthentication({
      optionsJSON: {
        challenge: btoa(challengeStr),
        allowCredentials: [{ id: credentialIdBase64, type: "public-key" }],
        userVerification: "required",
        // @simplewebauthn/browser declares its own extension type without `prf`; the DOM's has it. Same object,
        // hence the cast.
        extensions: {
          prf: { eval: { first: WEBAUTHN_PRF_APP_SALT } },
        } as unknown as AuthenticationExtensionsClientInputs,
      },
    });
  } catch (err) {
    throw new Error(
      `WebAuthn assertion failed — ${String(err)}`
    );
  }

  const prfFirst = (
    authResponse.clientExtensionResults as {
      prf?: { results?: { first?: ArrayBuffer | Uint8Array } };
    }
  ).prf?.results?.first;

  if (prfFirst == null) {
    throw new Error(
      "WebAuthn authenticator does not support the PRF extension. " +
        "PRF (hmac-secret) is required for WebAuthn-backed key wrapping."
    );
  }

  return normalizePrfOutput(prfFirst);
}

/**
 * The master key from a passphrase; without a salt, a new one is drawn (setup). Salt and parameters are public and
 * come back to be stored (INV-KEY-03). Passphrase strength is judged by the screens (NFR-SEC-05), not here.
 */
export async function deriveMasterKey(
  passphrase: string,
  params: Argon2idParams,
  salt: Uint8Array | null
): Promise<{ masterKey: MasterKey; salt: Uint8Array; params: Argon2idParams }> {
  const { masterKey, salt: effectiveSalt, params: effectiveParams, rawBytes } =
    await deriveMasterKeyWithRaw(passphrase, params, salt);

  rawBytes.fill(0);

  return { masterKey, salt: effectiveSalt, params: effectiveParams };
}

/**
 * Internal, never exported: gives the raw bytes, which the caller MUST zero. Only wrapping needs them, since the
 * key itself cannot be extracted (INV-KEY-03).
 */
async function deriveMasterKeyWithRaw(
  passphrase: string,
  params: Argon2idParams,
  salt: Uint8Array | null
): Promise<{
  masterKey: MasterKey;
  salt: Uint8Array;
  params: Argon2idParams;
  rawBytes: Uint8Array;
}> {
  const effectiveSalt: Uint8Array =
    salt ?? crypto.getRandomValues(new Uint8Array(16));

  const raw = await argon2id({
    password: passphrase,
    salt: effectiveSalt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memory,
    hashLength: 32,
    outputType: "binary",
  });

  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await importRawAsAesGcm256(raw);
  } catch (error) {
    raw.fill(0);
    throw error;
  }

  return {
    masterKey: asMasterKey(cryptoKey),
    salt: effectiveSalt,
    params,
    rawBytes: raw,
  };
}

/**
 * Creates the space's key record. With a credential, device unlock is set up too; when the authenticator cannot,
 * the error reaches the caller and nothing is written.
 */
export async function setupMasterKey(
  passphrase: string,
  params: Argon2idParams = DEFAULT_ARGON2ID_PARAMS,
  credentialId?: Uint8Array
): Promise<MasterKey> {
  const { masterKey, salt, rawBytes } = await deriveMasterKeyWithRaw(
    passphrase,
    params,
    null
  );

  try {
    const { ciphertext: verificationToken, iv: verificationIv } =
      await seal(VERIFICATION_CONSTANT, masterKey);

    let webAuthnHandle: Uint8Array | null = null;
    let wrappedKey: Uint8Array | null = null;
    let wrappedIv: Uint8Array | null = null;

    if (credentialId != null) {
      try {
        const wrapped = await wrapMasterKeyWithWebAuthn(rawBytes, credentialId);
        webAuthnHandle = wrapped.webAuthnHandle;
        wrappedKey = wrapped.wrappedKey;
        wrappedIv = wrapped.wrappedIv;
      } catch (err) {
        throw new Error(
          `setupMasterKey: WebAuthn wrap failed — ${String(err)}. ` +
            "WebAuthn daily unlock will not be available. " +
            "Re-call setupMasterKey without credentialId to complete passphrase-only setup."
        );
      }
    }

    // add, not put: a space made meanwhile in another tab must never lose its key.
    await db.keyMeta.add({
      id: "primary",
      argon2idSalt: salt,
      argon2idParams: params,
      webAuthnHandle,
      wrappedKey,
      wrappedIv,
      verificationToken,
      verificationIv,
    });

    return masterKey;
  } finally {
    rawBytes.fill(0);
  }
}

/** True when the browser exposes WebAuthn at all; PRF support is only known at registration. */
export function isWebAuthnAvailable(): boolean {
  return typeof PublicKeyCredential !== "undefined" && typeof navigator !== "undefined" && navigator.credentials != null;
}

export async function hasWebAuthnUnlock(): Promise<boolean> {
  const meta = await db.keyMeta.get("primary");
  return meta?.webAuthnHandle != null;
}

/**
 * Adds device unlock to an existing space. The session key cannot be extracted (INV-KEY-03), so the passphrase is
 * asked again to derive the bytes to wrap. Written only after the wrap worked: a failure leaves the passphrase as
 * it was.
 */
export async function enableWebAuthnUnlock(passphrase: string): Promise<void> {
  const meta = await requireKeyMeta();
  const rawBytes = await rawFromPassphrase(passphrase, meta);
  if (rawBytes == null) throw new Error("enableWebAuthnUnlock: incorrect passphrase");
  try {
    const credentialId = await createWebAuthnCredential();
    const wrapped = await wrapMasterKeyWithWebAuthn(rawBytes, credentialId);
    await updateSameSpace(meta, wrapped);
  } finally {
    rawBytes.fill(0);
  }
}

export async function disableWebAuthnUnlock(): Promise<void> {
  await db.keyMeta.update("primary", { webAuthnHandle: null, wrappedKey: null, wrappedIv: null });
}

/**
 * Seals the raw master key under a key the authenticator derives (WebAuthn PRF). Browser only. The caller MUST
 * zero its own copy of the bytes.
 */
export async function wrapMasterKeyWithWebAuthn(
  rawMasterKeyBytes: Uint8Array,
  credentialId: Uint8Array
): Promise<{
  webAuthnHandle: Uint8Array;
  wrappedKey: Uint8Array;
  wrappedIv: Uint8Array;
}> {
  try {
    const prfBytes = await assertPrfBytes(credentialId);
    let wrappingKey: CryptoKey;
    try {
      wrappingKey = await importRawAsAesGcm256(prfBytes);
    } finally {
      prfBytes.fill(0);
    }

    const wrappingMasterKey = { _brand: "MasterKey" as const, key: wrappingKey };
    const { ciphertext: wrappedKey, iv: wrappedIv } = await seal(
      rawMasterKeyBytes,
      wrappingMasterKey
    );

    return { webAuthnHandle: credentialId, wrappedKey, wrappedIv };
  } finally {
    rawMasterKeyBytes.fill(0);
  }
}

export async function unwrapMasterKeyWithWebAuthn(
  webAuthnHandle: Uint8Array,
  wrappedKey: Uint8Array,
  wrappedIv: Uint8Array
): Promise<MasterKey> {
  const rawBytes = await rawFromDevice(webAuthnHandle, wrappedKey, wrappedIv);
  try {
    return asMasterKey(await importRawAsAesGcm256(rawBytes));
  } finally {
    rawBytes.fill(0);
  }
}

/** The caller MUST zero the returned bytes. */
async function rawFromDevice(webAuthnHandle: Uint8Array, wrappedKey: Uint8Array, wrappedIv: Uint8Array): Promise<Uint8Array> {
  const prfBytes = await assertPrfBytes(webAuthnHandle);
  let wrappingKey: CryptoKey;
  try {
    wrappingKey = await importRawAsAesGcm256(prfBytes);
  } finally {
    prfBytes.fill(0);
  }

  const wrappingMasterKey = { _brand: "MasterKey" as const, key: wrappingKey };
  return await open({ ciphertext: wrappedKey, iv: wrappedIv }, wrappingMasterKey);
}

/** Seals a provider key of the user's own (INV-KEY-02/03). It never goes to the edge. */
export async function storeBYOKey(
  providerId: string,
  rawApiKey: string,
  masterKey: MasterKey
): Promise<void> {
  const encoder = new TextEncoder();
  const rawBytes = encoder.encode(rawApiKey);

  let ciphertext: Uint8Array;
  let iv: Uint8Array;
  try {
    ({ ciphertext, iv } = await seal(rawBytes, masterKey));
  } finally {
    rawBytes.fill(0);
  }

  await db.byoProviderKeys.put({
    id: providerId,
    provider: providerId,
    ciphertext,
    iv,
  });
}

/** For one provider call: use the key at once, never store, log or pass it on (INV-KEY-02). */
export async function decryptBYOKey(
  providerId: string,
  masterKey: MasterKey
): Promise<string> {
  const record = await db.byoProviderKeys.get(providerId);
  if (record == null) {
    throw new Error(
      `decryptBYOKey: no BYO key stored for provider "${providerId}"`
    );
  }

  const plaintext = await open(
    { ciphertext: record.ciphertext, iv: record.iv },
    masterKey
  );

  try {
    return new TextDecoder().decode(plaintext);
  } finally {
    plaintext.fill(0);
  }
}

/** A failed decryption is the answer here, not an error: the authentication tag is what tells a wrong passphrase. */
export async function verifyPassphrase(passphrase: string): Promise<boolean> {
  return (await openWithPassphrase(passphrase)) != null;
}

/** The session master key for a passphrase, or null when it is not the right one. */
export async function openWithPassphrase(passphrase: string): Promise<MasterKey | null> {
  const rawBytes = await rawFromPassphrase(passphrase, await requireKeyMeta());
  if (rawBytes == null) return null;
  try {
    return asMasterKey(await importRawAsAesGcm256(rawBytes));
  } finally {
    rawBytes.fill(0);
  }
}

export type KeySource =
  | { kind: "recoveryKey"; code: string }
  | { kind: "device" };

async function requireKeyMeta(): Promise<KeyMetaRecord> {
  const meta = await db.keyMeta.get("primary");
  if (meta == null) throw new Error("keyMeta not initialised — call setupMasterKey first");
  return meta;
}

/**
 * Writes only the given fields, and only into the space they were made for: another tab may have
 * changed other fields, or erased the space and made a new one, since `meta` was read.
 */
async function updateSameSpace(meta: KeyMetaRecord, changes: Partial<KeyMetaRecord>): Promise<void> {
  await db.transaction("rw", db.keyMeta, async () => {
    const current = await requireKeyMeta();
    // Sealed once at setup under a random nonce and never rewritten: it names the space.
    if (current.verificationIv.some((byte, index) => byte !== meta.verificationIv[index])) throw new Error("this space was replaced");
    await db.keyMeta.update("primary", changes);
  });
}

/** True when these bytes are the space's master key: they open the known constant sealed at setup. */
async function isMasterKey(rawBytes: Uint8Array, meta: KeyMetaRecord): Promise<boolean> {
  try {
    const masterKey = asMasterKey(await importRawAsAesGcm256(rawBytes));
    (await open({ ciphertext: meta.verificationToken, iv: meta.verificationIv }, masterKey)).fill(0);
    return true;
  } catch {
    return false;
  }
}

/**
 * The one way from a passphrase to the master key, for spaces that never changed it (the derivation
 * is the key) and for those that did (the derivation unwraps it). Null when it is not the right one.
 * Internal: the caller MUST zero the returned bytes.
 */
async function rawFromPassphrase(passphrase: string, meta: KeyMetaRecord): Promise<Uint8Array | null> {
  const { masterKey: derived, rawBytes } = await deriveMasterKeyWithRaw(passphrase, meta.argon2idParams, meta.argon2idSalt);
  let candidate = rawBytes;
  if (meta.phraseWrappedKey != null && meta.phraseWrappedIv != null) {
    rawBytes.fill(0);
    try {
      candidate = await open({ ciphertext: meta.phraseWrappedKey, iv: meta.phraseWrappedIv }, derived);
    } catch {
      return null;
    }
  }
  if (await isMasterKey(candidate, meta)) return candidate;
  candidate.fill(0);
  return null;
}

/** Internal: the caller MUST zero the returned bytes. Null when the source does not open this space. */
async function rawFrom(source: KeySource, meta: KeyMetaRecord): Promise<Uint8Array | null> {
  let candidate: Uint8Array;
  if (source.kind === "device") {
    if (meta.webAuthnHandle == null || meta.wrappedKey == null || meta.wrappedIv == null) return null;
    candidate = await rawFromDevice(meta.webAuthnHandle, meta.wrappedKey, meta.wrappedIv);
  } else {
    const code = await readRecoveryCode(source.code);
    if (code == null || meta.recoveryWrappedKey == null || meta.recoveryWrappedIv == null) return null;
    try {
      candidate = await open({ ciphertext: meta.recoveryWrappedKey, iv: meta.recoveryWrappedIv }, await recoveryWrappingKey(code));
    } catch {
      return null;
    }
  }
  if (await isMasterKey(candidate, meta)) return candidate;
  candidate.fill(0);
  return null;
}

/** Whether a recovery key opens this space, to say so before a new passphrase is chosen. */
export async function recoveryKeyOpens(code: string): Promise<boolean> {
  const rawBytes = await rawFrom({ kind: "recoveryKey", code }, await requireKeyMeta());
  rawBytes?.fill(0);
  return rawBytes != null;
}

/**
 * Puts a new passphrase in place and returns the session key, or null when the source does not open
 * the space. One write, after everything has been proved: a failure leaves the old passphrase working.
 * Device unlock and the recovery key stay valid, since the master key is the same.
 */
export async function changePassphrase(source: KeySource, passphrase: string, params: Argon2idParams = DEFAULT_ARGON2ID_PARAMS): Promise<MasterKey | null> {
  const meta = await requireKeyMeta();
  const rawBytes = await rawFrom(source, meta);
  if (rawBytes == null) return null;
  try {
    const { masterKey: wrappingKey, salt } = await deriveMasterKey(passphrase, params, null);
    const { ciphertext: phraseWrappedKey, iv: phraseWrappedIv } = await seal(rawBytes, wrappingKey);
    const masterKey = asMasterKey(await importRawAsAesGcm256(rawBytes));
    await updateSameSpace(meta, { argon2idSalt: salt, argon2idParams: params, phraseWrappedKey, phraseWrappedIv });
    return masterKey;
  } finally {
    rawBytes.fill(0);
  }
}

export async function hasRecoveryKey(): Promise<boolean> {
  return (await db.keyMeta.get("primary"))?.recoveryWrappedKey != null;
}

/** A recovery key shown to the person but not in force until `save`: leaving the page keeps the old one. */
export type PreparedRecoveryKey = { code: string; save: () => Promise<void> };

export async function prepareRecoveryKey(passphrase: string): Promise<PreparedRecoveryKey | null> {
  const meta = await requireKeyMeta();
  const rawBytes = await rawFromPassphrase(passphrase, meta);
  if (rawBytes == null) return null;
  try {
    const code = await generateRecoveryCode();
    const { ciphertext: recoveryWrappedKey, iv: recoveryWrappedIv } = await seal(rawBytes, await recoveryWrappingKey((await readRecoveryCode(code))!));
    return { code, save: () => updateSameSpace(meta, { recoveryWrappedKey, recoveryWrappedIv }) };
  } finally {
    rawBytes.fill(0);
  }
}

/** Device unlock with this device's own screen lock; never on a page opened by IP address, which WebAuthn refuses. */
export async function isDeviceUnlockReady(): Promise<boolean> {
  if (!isWebAuthnAvailable() || /^[\d.]+$|:/.test(window.location.hostname)) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}
