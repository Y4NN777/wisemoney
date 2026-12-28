import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EncryptedEnvelope, MasterKey } from "@/crypto/envelope.ts";
import type { FinancialEventRecord } from "@/db/schema.ts";

const open = vi.hoisted(() => vi.fn<(envelope: EncryptedEnvelope) => Promise<Uint8Array>>());
vi.mock("@/crypto/envelope.ts", () => ({ open }));

import { forgetEventPayloads, readEventPayload } from "./openedEvents.ts";

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
const event = (id: string, payload: unknown) => ({ id, timestamp: 1, type: "account_created", entityId: id, ciphertext: bytes(payload), iv: new Uint8Array(12) }) as FinancialEventRecord;
const newKey = () => ({}) as MasterKey;

beforeEach(() => {
  open.mockReset();
  open.mockImplementation((envelope) => Promise.resolve(envelope.ciphertext.slice()));
});

describe("readEventPayload", () => {
  it("opens an event once, however many screens read it, even at the same time", async () => {
    const key = newKey();
    const reads = await Promise.all([readEventPayload(event("a", { name: "Cash" }), key), readEventPayload(event("a", { name: "Cash" }), key)]);
    expect([...reads, await readEventPayload(event("a", { name: "Cash" }), key)]).toEqual([{ name: "Cash" }, { name: "Cash" }, { name: "Cash" }]);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("gives each reader its own copy", async () => {
    const key = newKey();
    const first = await readEventPayload(event("a", { name: "Cash" }), key) as { name: string };
    first.name = "changed";
    expect(await readEventPayload(event("a", { name: "Cash" }), key)).toEqual({ name: "Cash" });
  });

  it("opens again what was replaced, what another key sealed, and everything once locked", async () => {
    const key = newKey();
    await readEventPayload(event("a", { name: "Cash" }), key);
    expect(await readEventPayload(event("a", { name: "Bank" }), key)).toEqual({ name: "Bank" });
    await readEventPayload(event("a", { name: "Bank" }), newKey());
    forgetEventPayloads();
    await readEventPayload(event("a", { name: "Bank" }), key);
    expect(open).toHaveBeenCalledTimes(4);
  });

  it("does not keep a failure", async () => {
    const key = newKey();
    open.mockRejectedValueOnce(new Error("damaged"));
    await expect(readEventPayload(event("a", { name: "Cash" }), key)).rejects.toThrow("damaged");
    expect(await readEventPayload(event("a", { name: "Cash" }), key)).toEqual({ name: "Cash" });
  });
});
