import { open, type EncryptedEnvelope, type MasterKey } from "@/crypto/envelope.ts";
import type { FinancialEventRecord } from "@/db/schema.ts";
import type { FinancialEventPayload } from "./eventStore.ts";

type Opened = EncryptedEnvelope & { text: Promise<string> };

/**
 * What has been opened since the space was, in memory only. Events are never rewritten, and every figure is
 * worked out from all of them: opening the whole history at each reading made the app slower with every movement.
 */
let session: { key: MasterKey; events: Map<string, Opened> } | null = null;

/** Called wherever the space is locked or erased: nothing readable outlives the key. */
export function forgetEventPayloads(): void {
  session = null;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, index) => byte === b[index]);

async function openText(event: EncryptedEnvelope, masterKey: MasterKey): Promise<string> {
  const plaintext = await open({ ciphertext: event.ciphertext, iv: event.iv }, masterKey);
  try {
    return new TextDecoder().decode(plaintext);
  } finally {
    plaintext.fill(0);
  }
}

/** The payload of an event, as the caller's own copy. Restoring a backup can replace an event, so its bytes are compared. */
export async function readEventPayload(event: Pick<FinancialEventRecord, "id" | "ciphertext" | "iv">, masterKey: MasterKey): Promise<FinancialEventPayload> {
  if (session?.key !== masterKey) session = { key: masterKey, events: new Map() };
  const { events } = session;
  let opened = events.get(event.id);
  if (opened == null || !sameBytes(opened.iv, event.iv) || !sameBytes(opened.ciphertext, event.ciphertext)) {
    opened = { ciphertext: event.ciphertext, iv: event.iv, text: openText(event, masterKey) };
    events.set(event.id, opened);
  }
  try {
    return JSON.parse(await opened.text) as FinancialEventPayload;
  } catch (error) {
    if (events.get(event.id) === opened) events.delete(event.id);
    throw error;
  }
}
