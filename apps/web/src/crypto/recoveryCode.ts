import type { MasterKey } from "./envelope.ts";

/**
 * The recovery key as a person holds it: 28 characters in groups of four, without the letters that
 * look like digits (Crockford base 32). 26 are random (130 bits), so no slow derivation is needed;
 * the last two catch a mistyped character before anything is tried.
 */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const RANDOM_LENGTH = 26;
const CHECK_LENGTH = 2;
const GROUP = 4;
const BITS_MASK = 31;
const KEY_INFO = new TextEncoder().encode("wisemoney-recovery-key-v1");

async function checkCharacters(random: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(random)));
  return Array.from(digest.subarray(0, CHECK_LENGTH), (byte) => ALPHABET[byte & BITS_MASK]).join("");
}

export async function generateRecoveryCode(): Promise<string> {
  // 32 divides 256, so masking a random byte is uniform.
  const random = Array.from(crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH)), (byte) => ALPHABET[byte & BITS_MASK]).join("");
  const code = random + await checkCharacters(random);
  return code.match(new RegExp(`.{${GROUP}}`, "g"))!.join("-");
}

/** The code as typed or pasted, back to its plain form; null when it cannot be one of ours. */
export async function readRecoveryCode(typed: string): Promise<string | null> {
  const plain = typed.toUpperCase().replace(/[\s\p{P}]/gu, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (plain.length !== RANDOM_LENGTH + CHECK_LENGTH || [...plain].some((character) => !ALPHABET.includes(character))) return null;
  const random = plain.slice(0, RANDOM_LENGTH);
  return await checkCharacters(random) === plain.slice(RANDOM_LENGTH) ? plain : null;
}

/** The code inside a downloaded key file, whatever text surrounds it. */
export async function findRecoveryCode(text: string): Promise<string | null> {
  for (const [candidate] of text.matchAll(/(?:[0-9A-Z]{4}-){6}[0-9A-Z]{4}/gi)) {
    if (await readRecoveryCode(candidate) != null) return candidate;
  }
  return null;
}

/** The key that wraps the master key, from the plain form of a code. */
export async function recoveryWrappingKey(plainCode: string): Promise<MasterKey> {
  const secret = await crypto.subtle.importKey("raw", new TextEncoder().encode(plainCode.slice(0, RANDOM_LENGTH)), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: KEY_INFO },
    secret, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
  return { _brand: "MasterKey", key };
}
