import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted((): { record: unknown } => ({ record: undefined }));
vi.mock("../db/schema.ts", () => ({ db: { transaction: (_mode: string, _table: unknown, run: () => Promise<unknown>) => run(), keyMeta: {
  get: () => Promise.resolve(store.record),
  add: (record: unknown) => { store.record = record; return Promise.resolve("primary"); },
  update: (_id: string, changes: object) => { store.record = { ...(store.record as object), ...changes }; return Promise.resolve(1); },
} } }));
import { prepareRecoveryKey, setupMasterKey } from "../crypto/keyManagement.ts";
import { generateRecoveryCode, readRecoveryCode } from "../crypto/recoveryCode.ts";
import { readOpening } from "./readOpening.ts";

/** Cheap derivation for tests only. */
const TEST_PARAMS = { memory: 1024, iterations: 1, parallelism: 1 };
const PHRASE = "mangue tambour soleil panier";
/** Letters that also read as a well-formed recovery key. */
const KEY_SHAPED = "table lampe chien calebasse moto";

beforeEach(() => { store.record = undefined; });

describe("what is given to the opening screen", () => {
  it.each([PHRASE, "1. Mangue 2. Tambour 3. Soleil 4. Panier", "mangue, tambour, soleil, panier"])("opens with %j", async (typed) => {
    await setupMasterKey(PHRASE, TEST_PARAMS);
    expect((await readOpening(typed)).kind).toBe("open");
    expect(await readOpening("pirogue miel lanterne village")).toEqual({ kind: "wrong" });
  });

  it("opens with a phrase that has the shape of a recovery key", async () => {
    expect(await readRecoveryCode(KEY_SHAPED)).not.toBeNull();
    await setupMasterKey(KEY_SHAPED, TEST_PARAMS);
    expect((await readOpening(KEY_SHAPED)).kind).toBe("open");
  });

  it("tells the recovery key of this space from another one", async () => {
    await setupMasterKey(PHRASE, TEST_PARAMS);
    const prepared = (await prepareRecoveryKey(PHRASE))!;
    await prepared.save();
    expect(await readOpening(prepared.code)).toEqual({ kind: "recoveryKey" });
    expect(await readOpening(await generateRecoveryCode())).toEqual({ kind: "otherRecoveryKey" });
  });
});
