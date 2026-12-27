import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KeyMetaRecord } from "../db/schema.ts";

const store = vi.hoisted((): { record: unknown; failUpdate: boolean } => ({ record: undefined, failUpdate: false }));
vi.mock("../db/schema.ts", () => ({ db: { transaction: (_mode: string, _table: unknown, run: () => Promise<unknown>) => run(), keyMeta: {
  get: () => Promise.resolve(store.record),
  add: (record: unknown) => {
    if (store.record != null) return Promise.reject(new Error("already exists"));
    store.record = record;
    return Promise.resolve("primary");
  },
  update: (_id: string, changes: object) => {
    if (store.failUpdate) return Promise.reject(new Error("storage full"));
    store.record = { ...(store.record as object), ...changes };
    return Promise.resolve(1);
  },
} } }));
import { open, seal } from "./envelope.ts";
import { changePassphrase, hasRecoveryKey, openWithPassphrase, prepareRecoveryKey, recoveryKeyOpens, setupMasterKey, verifyPassphrase } from "./keyManagement.ts";
import { findRecoveryCode, generateRecoveryCode, readRecoveryCode } from "./recoveryCode.ts";

/** Cheap derivation for tests only. */
const TEST_PARAMS = { memory: 1024, iterations: 1, parallelism: 1 };
const OLD = "mangue tambour soleil panier";
const NEW = "pirogue miel lanterne village";
const NEWER = "sable guitare jardin coton";
const secret = new TextEncoder().encode("12 500 F");
const meta = () => store.record as KeyMetaRecord;

/** A space as every version before ADR-0019 wrote it, with one record sealed in it. */
async function spaceWithARecord() {
  return await seal(secret, await setupMasterKey(OLD, TEST_PARAMS));
}

beforeEach(() => { store.record = undefined; store.failUpdate = false; });

describe("recovery code", () => {
  it("reads back however it was typed, and refuses a mistake", async () => {
    const code = await generateRecoveryCode();
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/);
    const plain = code.replaceAll("-", "");
    expect(await readRecoveryCode(code)).toBe(plain);
    expect(await readRecoveryCode(` ${code.toLowerCase().replaceAll("-", " – ").replaceAll("0", "o").replaceAll("1", "l")} `)).toBe(plain);
    const wrongFirst = (plain[0] === "2" ? "3" : "2") + plain.slice(1);
    // Two check characters let one mistake in a thousand through; opening still refuses it.
    if (await readRecoveryCode(wrongFirst) != null) expect(await readRecoveryCode(wrongFirst)).toBe(wrongFirst);
    for (const wrong of ["", plain.slice(1), `${plain}A`, "U".repeat(28), "mangue tambour"]) expect(await readRecoveryCode(wrong)).toBeNull();
  });

  it("is found in the downloaded file, and in no other text", async () => {
    const code = await generateRecoveryCode();
    expect(await findRecoveryCode(`WiseMoney – clé de secours\r\n\r\n${code}\r\n\r\nGardez-la ailleurs.`)).toBe(code);
    expect(await findRecoveryCode("Une liste de courses")).toBeNull();
  });

  it("never repeats", async () => {
    const codes = await Promise.all(Array.from({ length: 50 }, generateRecoveryCode));
    expect(new Set(codes).size).toBe(50);
  });
});

describe("forgotten passphrase", () => {
  it("opens a space made before recovery existed", async () => {
    const record = await spaceWithARecord();
    expect(meta().phraseWrappedKey).toBeUndefined();
    expect(await open(record, (await openWithPassphrase(OLD))!)).toEqual(secret);
    expect(await openWithPassphrase(NEW)).toBeNull();
    expect(await hasRecoveryKey()).toBe(false);
  });

  it("puts a new passphrase in place with the recovery key, without touching the data", async () => {
    const record = await spaceWithARecord();
    const prepared = (await prepareRecoveryKey(OLD))!;
    await prepared.save();
    expect(await recoveryKeyOpens(prepared.code)).toBe(true);

    const session = await changePassphrase({ kind: "recoveryKey", code: prepared.code }, NEW, TEST_PARAMS);
    expect(await open(record, session!)).toEqual(secret);
    expect(await open(record, (await openWithPassphrase(NEW))!)).toEqual(secret);
    expect(await verifyPassphrase(OLD)).toBe(false);
    expect(session!.key.extractable).toBe(false);

    // The same recovery key still works after the change, and so does a second change.
    await changePassphrase({ kind: "recoveryKey", code: prepared.code }, NEWER, TEST_PARAMS);
    expect(await open(record, (await openWithPassphrase(NEWER))!)).toEqual(secret);
    expect(await verifyPassphrase(NEW)).toBe(false);
  });

  it("makes a recovery key that opens the data after the passphrase has changed", async () => {
    const record = await spaceWithARecord();
    const first = (await prepareRecoveryKey(OLD))!;
    await first.save();
    await changePassphrase({ kind: "recoveryKey", code: first.code }, NEW, TEST_PARAMS);
    const prepared = (await prepareRecoveryKey(NEW))!;
    await prepared.save();
    expect(await open(record, (await changePassphrase({ kind: "recoveryKey", code: prepared.code }, NEWER, TEST_PARAMS))!)).toEqual(secret);
  });

  it("refuses a wrong source and leaves the key record as it was", async () => {
    await spaceWithARecord();
    await (await prepareRecoveryKey(OLD))!.save();
    const before = { ...meta() };
    expect(await changePassphrase({ kind: "recoveryKey", code: await generateRecoveryCode() }, NEW, TEST_PARAMS)).toBeNull();
    expect(await changePassphrase({ kind: "recoveryKey", code: "mangue" }, NEW, TEST_PARAMS)).toBeNull();
    expect(await changePassphrase({ kind: "device" }, NEW, TEST_PARAMS)).toBeNull();
    expect(await prepareRecoveryKey("autre")).toBeNull();
    expect(meta()).toEqual(before);
  });

  it("keeps the old passphrase when the new one could not be written", async () => {
    await spaceWithARecord();
    const { code, save } = (await prepareRecoveryKey(OLD))!;
    await save();
    store.failUpdate = true;
    await expect(changePassphrase({ kind: "recoveryKey", code }, NEW, TEST_PARAMS)).rejects.toThrow("storage full");
    expect(await verifyPassphrase(OLD)).toBe(true);
  });

  it("never touches a space made in another tab", async () => {
    await spaceWithARecord();
    const prepared = (await prepareRecoveryKey(OLD))!;
    const mine = meta();
    await expect(setupMasterKey(NEW, TEST_PARAMS)).rejects.toThrow("already exists");
    expect(meta()).toBe(mine);

    store.record = undefined;
    await setupMasterKey(NEW, TEST_PARAMS);
    const theirs = meta();
    await expect(prepared.save()).rejects.toThrow("replaced");
    expect(meta()).toBe(theirs);
  });

  it("puts a prepared key in force only once saved, and then refuses the one before", async () => {
    await spaceWithARecord();
    const first = (await prepareRecoveryKey(OLD))!;
    expect(await hasRecoveryKey()).toBe(false);
    await first.save();
    const second = (await prepareRecoveryKey(OLD))!;
    expect(await recoveryKeyOpens(first.code)).toBe(true);
    await second.save();
    expect(await recoveryKeyOpens(second.code)).toBe(true);
    expect(await recoveryKeyOpens(first.code)).toBe(false);
  });
});
