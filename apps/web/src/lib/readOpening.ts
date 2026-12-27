import type { MasterKey } from "../crypto/envelope.ts";
import { openWithPassphrase, recoveryKeyOpens } from "../crypto/keyManagement.ts";
import { readRecoveryCode } from "../crypto/recoveryCode.ts";
import { phraseCandidates } from "./privatePhrase.ts";

export type Opening =
  | { kind: "open"; masterKey: MasterKey }
  | { kind: "recoveryKey" }
  | { kind: "otherRecoveryKey" }
  | { kind: "wrong" };

/**
 * What a text given to the opening screen turns out to be. The recovery key is copied right after the
 * phrase at setup, so it is often what gets pasted. A phrase can have the shape of a key by chance:
 * only a key that opens this space stops the phrase from being tried.
 */
export async function readOpening(typed: string): Promise<Opening> {
  const looksLikeKey = await readRecoveryCode(typed) != null;
  if (looksLikeKey && await recoveryKeyOpens(typed)) return { kind: "recoveryKey" };
  for (const candidate of phraseCandidates(typed)) {
    const masterKey = await openWithPassphrase(candidate);
    if (masterKey != null) return { kind: "open", masterKey };
  }
  return { kind: looksLikeKey ? "otherRecoveryKey" : "wrong" };
}
