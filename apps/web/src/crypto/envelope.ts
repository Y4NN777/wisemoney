/**
 * The sealed record: AES-GCM 256, one random IV each (INV-PERS-02, data-model.md §A.1).
 * Index keys stay readable beside it; everything financial is inside.
 */

/** Opaque wrapper so raw CryptoKey objects don't leak into domain code. */
export type MasterKey = { readonly _brand: "MasterKey"; readonly key: CryptoKey };

/** Wire type stored alongside every encrypted record in IndexedDB. */
export type EncryptedEnvelope = {
  ciphertext: Uint8Array;
  iv: Uint8Array;
};

/** A new IV at every call: using one twice with the same key breaks AES-GCM entirely. */
export async function seal(
  plaintext: Uint8Array,
  masterKey: MasterKey
): Promise<EncryptedEnvelope> {
  // 96 bits, the length AES-GCM is specified for (NIST SP 800-38D §5.2.1.1).
  const iv: Uint8Array<ArrayBuffer> = crypto.getRandomValues(new Uint8Array(12));
  // slice(): Web Crypto's types want a plain ArrayBuffer behind the view.
  const plaintextNorm: Uint8Array<ArrayBuffer> = plaintext.slice();

  try {
    const buf = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      masterKey.key,
      plaintextNorm
    );
    return { ciphertext: new Uint8Array(buf), iv };
  } finally {
    // The copy may hold key bytes; the caller zeroes its own.
    plaintextNorm.fill(0);
  }
}

/**
 * Throws when the key is wrong or the data was changed. Not caught here: callers must see it, or damaged data
 * would pass for empty.
 */
export async function open(
  envelope: EncryptedEnvelope,
  masterKey: MasterKey
): Promise<Uint8Array> {
  const iv: Uint8Array<ArrayBuffer> = envelope.iv.slice();
  const ciphertext: Uint8Array<ArrayBuffer> = envelope.ciphertext.slice();

  const buf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    masterKey.key,
    ciphertext
  );

  return new Uint8Array(buf);
}
