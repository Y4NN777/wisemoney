/**
 * The client auth session. The real envelope runs, under a generated key, so the sealing itself is tested without
 * Argon2id's cost.
 * INV-AUTH-06: the stored record holds the sealed refresh token and nothing else.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AuthSessionRecord } from "@/db/schema.ts";
import type { AuthTokenResponse } from "@/edge/edgeClient.ts";

const { fakeAuthSession } = vi.hoisted(() => {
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

    delete(id: string): Promise<void> {
      this.store.delete(id);
      return Promise.resolve();
    }

    clear(): void {
      this.store.clear();
    }

    peek(id: string): T | undefined {
      return this.store.get(id);
    }
  }

  return { fakeAuthSession: new FakeTable<AuthSessionRecord>() };
});

vi.mock("@/db/schema.ts", () => ({
  db: {
    authSession: fakeAuthSession,
  },
}));

const { mockLoginUser, mockRegisterUser, mockRefreshSession, MockedEdgeAuthError } =
  vi.hoisted(() => {
    class MockedEdgeAuthError extends Error {
      readonly status: number;
      constructor(status: number, message: string) {
        super(message);
        this.name = "EdgeAuthError";
        this.status = status;
      }
    }

    return {
      mockLoginUser: vi.fn<(email: string, password: string) => Promise<AuthTokenResponse>>(),
      mockRegisterUser: vi.fn<(email: string, password: string) => Promise<void>>(),
      mockRefreshSession: vi.fn<(token: string) => Promise<AuthTokenResponse>>(),
      MockedEdgeAuthError,
    };
  });

vi.mock("@/edge/edgeClient.ts", () => ({
  loginUser: mockLoginUser,
  registerUser: mockRegisterUser,
  refreshSession: mockRefreshSession,
  EdgeAuthError: MockedEdgeAuthError,
}));

import {
  login,
  register,
  refresh,
  getAccessToken,
  restoreSession,
  lockSession,
  logout,
  getSessionStatus,
  __resetSessionForTest,
  __getSessionStateForTest,
} from "./session.ts";

async function makeTestMasterKey() {
  const raw = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  return { _brand: "MasterKey" as const, key: raw };
}

function makeTokenResponse(
  accessToken = "access.jwt",
  refreshToken = "refresh.jwt",
  expiresIn = 900
): AuthTokenResponse {
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: "Bearer",
    expires_in: expiresIn,
  };
}

beforeEach(() => {
  fakeAuthSession.clear();
  __resetSessionForTest();
  vi.clearAllMocks();
});

describe("register", () => {
  it("delegates to registerUser and resolves", async () => {
    mockRegisterUser.mockResolvedValueOnce(undefined);
    await expect(register("a@b.com", "pass")).resolves.toBeUndefined();
    expect(mockRegisterUser).toHaveBeenCalledWith("a@b.com", "pass");
  });

  it("propagates EdgeAuthError from registerUser", async () => {
    mockRegisterUser.mockRejectedValueOnce(new MockedEdgeAuthError(409, "conflict"));
    await expect(register("a@b.com", "pass")).rejects.toBeInstanceOf(MockedEdgeAuthError);
  });
});

describe("login", () => {
  it("stores access token in-memory and sets status authenticated", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("tok.access", "tok.refresh", 900));

    await login("u@x.com", "pass", masterKey);

    expect(getSessionStatus()).toBe("authenticated");
    const { accessToken } = __getSessionStateForTest();
    expect(accessToken).toBe("tok.access");
  });

  it("seals the refresh token into authSession — not the access token", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("AT", "RT", 900));

    await login("u@x.com", "pass", masterKey);

    const record = fakeAuthSession.peek("primary");
    expect(record).toBeDefined();

    if (record === undefined) throw new Error("record should exist");

    const recordAsMap = record as Record<string, unknown>;
    expect(recordAsMap["access_token"]).toBeUndefined();

    const plaintextBytes = new TextEncoder().encode("RT");
    const bytesMatch =
      record.refreshCiphertext.byteLength === plaintextBytes.byteLength &&
      record.refreshCiphertext.every((b, i) => b === plaintextBytes[i]);
    expect(bytesMatch).toBe(false);
  });

  it("access token is NEVER written to the authSession record", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("SECRET_ACCESS", "refresh.tok", 900));

    await login("u@x.com", "pass", masterKey);

    const record = fakeAuthSession.peek("primary");
    if (record === undefined) throw new Error("record should exist");

    const accessTokenBytes = new TextEncoder().encode("SECRET_ACCESS");
    const ciphertextContainsAccessToken =
      record.refreshCiphertext.byteLength >= accessTokenBytes.byteLength &&
      [...Array(record.refreshCiphertext.byteLength - accessTokenBytes.byteLength + 1).keys()].some(
        (offset) => accessTokenBytes.every((b, i) => record.refreshCiphertext[offset + i] === b)
      );
    expect(ciphertextContainsAccessToken).toBe(false);
  });
});

describe("refresh", () => {
  it("rotates: reseals new refresh token and updates in-memory access token", async () => {
    const masterKey = await makeTestMasterKey();

    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("old.access", "old.refresh", 900));
    await login("u@x.com", "pass", masterKey);

    const recordAfterLogin = fakeAuthSession.peek("primary");
    const ivAfterLogin = recordAfterLogin?.refreshIv.slice();

    mockRefreshSession.mockResolvedValueOnce(
      makeTokenResponse("new.access", "new.refresh", 900)
    );
    await refresh(masterKey);

    expect(__getSessionStateForTest().accessToken).toBe("new.access");

    const recordAfterRefresh = fakeAuthSession.peek("primary");
    expect(recordAfterRefresh).toBeDefined();
    if (recordAfterRefresh === undefined || ivAfterLogin === undefined)
      throw new Error("setup failure");

    // A fresh IV per seal: a changed one proves the token was sealed again.
    const ivUnchanged =
      recordAfterRefresh.refreshIv.byteLength === ivAfterLogin.byteLength &&
      recordAfterRefresh.refreshIv.every((b, i) => b === ivAfterLogin[i]);
    expect(ivUnchanged).toBe(false);
  });

  it("on 401 clears in-memory token and deletes authSession record", async () => {
    const masterKey = await makeTestMasterKey();

    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("access", "refresh", 900));
    await login("u@x.com", "pass", masterKey);

    mockRefreshSession.mockRejectedValueOnce(new MockedEdgeAuthError(401, "token revoked"));

    await expect(refresh(masterKey)).rejects.toBeInstanceOf(MockedEdgeAuthError);

    expect(__getSessionStateForTest().accessToken).toBeNull();
    expect(__getSessionStateForTest().status).toBe("unauthenticated");
    expect(fakeAuthSession.peek("primary")).toBeUndefined();
  });

  it("throws when no authSession record exists", async () => {
    const masterKey = await makeTestMasterKey();
    await expect(refresh(masterKey)).rejects.toThrow("no authSession record");
  });

  it("coalesces concurrent refreshes into one token rotation", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("old.access", "old.refresh", 900));
    await login("u@x.com", "pass", masterKey);

    let resolveRefresh!: (tokens: AuthTokenResponse) => void;
    mockRefreshSession.mockImplementationOnce(() => new Promise((resolve) => {
      resolveRefresh = resolve;
    }));

    const first = refresh(masterKey);
    const second = refresh(masterKey);
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledOnce());
    resolveRefresh(makeTokenResponse("new.access", "new.refresh", 900));

    await Promise.all([first, second]);
    expect(mockRefreshSession).toHaveBeenCalledOnce();
    expect(__getSessionStateForTest().accessToken).toBe("new.access");
  });
});

describe("getAccessToken", () => {
  it("returns the in-memory token when not near expiry", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("current.token", "rt", 900));
    await login("u@x.com", "pass", masterKey);

    const token = await getAccessToken(masterKey);
    expect(token).toBe("current.token");
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it("calls refresh when the token is within 30s of expiry", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("expiring", "rt", 900));
    await login("u@x.com", "pass", masterKey);

    // Five seconds left, inside the 30 s threshold.
    const stateAfterLogin = __getSessionStateForTest();
    __resetSessionForTest({
      status: stateAfterLogin.status,
      accessToken: stateAfterLogin.accessToken,
      accessTokenExpiresAt: Date.now() + 5_000,
    });

    mockRefreshSession.mockResolvedValueOnce(
      makeTokenResponse("refreshed.token", "new.rt", 900)
    );

    const token = await getAccessToken(masterKey);
    expect(token).toBe("refreshed.token");
    expect(mockRefreshSession).toHaveBeenCalledOnce();
  });

  it("calls refresh when there is no in-memory token at all", async () => {
    const masterKey = await makeTestMasterKey();

    // The state after a reload: a sealed token on the device, no access token in memory.
    const { seal } = await import("@/crypto/envelope.ts");
    const envelope = await seal(new TextEncoder().encode("rt.token"), masterKey);
    await fakeAuthSession.put({
      id: "primary",
      refreshCiphertext: envelope.ciphertext,
      refreshIv: envelope.iv,
    });

    mockRefreshSession.mockResolvedValueOnce(
      makeTokenResponse("restored.token", "new.rt", 900)
    );

    const token = await getAccessToken(masterKey);
    expect(token).toBe("restored.token");
  });
});

describe("lockSession", () => {
  it("drops the access token but preserves the sealed refresh session", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("access.token", "refresh.token", 900));
    await login("u@x.com", "pass", masterKey);

    lockSession();

    expect(__getSessionStateForTest()).toEqual({
      status: "locked",
      accessToken: null,
      accessTokenExpiresAt: null,
    });
    expect(fakeAuthSession.peek("primary")).toBeDefined();
  });

  it("prevents an in-flight refresh from re-authenticating after lock", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("old.access", "old.refresh", 900));
    await login("u@x.com", "pass", masterKey);

    let resolveRefresh!: (tokens: AuthTokenResponse) => void;
    mockRefreshSession.mockImplementationOnce(() => new Promise((resolve) => {
      resolveRefresh = resolve;
    }));
    const refreshing = refresh(masterKey);
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledOnce());

    lockSession();
    resolveRefresh(makeTokenResponse("new.access", "new.refresh", 900));

    await expect(refreshing).rejects.toMatchObject({ name: "AbortError" });
    expect(getSessionStatus()).toBe("locked");
    expect(__getSessionStateForTest().accessToken).toBeNull();
  });
});

describe("restoreSession", () => {
  it("resolves with status unauthenticated when no authSession record exists", async () => {
    const masterKey = await makeTestMasterKey();
    await restoreSession(masterKey);
    expect(getSessionStatus()).toBe("unauthenticated");
  });

  it("refreshes and sets authenticated when an authSession record exists", async () => {
    const masterKey = await makeTestMasterKey();

    const { seal } = await import("@/crypto/envelope.ts");
    const envelope = await seal(new TextEncoder().encode("stored.rt"), masterKey);
    await fakeAuthSession.put({
      id: "primary",
      refreshCiphertext: envelope.ciphertext,
      refreshIv: envelope.iv,
    });

    mockRefreshSession.mockResolvedValueOnce(
      makeTokenResponse("restored.access", "new.rt", 900)
    );

    await restoreSession(masterKey);

    expect(getSessionStatus()).toBe("authenticated");
    expect(__getSessionStateForTest().accessToken).toBe("restored.access");
  });
});

describe("logout", () => {
  it("clears in-memory token and deletes the authSession record", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("tok", "rt", 900));
    await login("u@x.com", "pass", masterKey);

    expect(fakeAuthSession.peek("primary")).toBeDefined();
    expect(__getSessionStateForTest().accessToken).toBe("tok");

    await logout();

    expect(__getSessionStateForTest().accessToken).toBeNull();
    expect(__getSessionStateForTest().status).toBe("unauthenticated");
    expect(fakeAuthSession.peek("primary")).toBeUndefined();
  });

  it("is idempotent: does not throw when already logged out", async () => {
    await expect(logout()).resolves.toBeUndefined();
  });

  it("wins over an in-flight refresh", async () => {
    const masterKey = await makeTestMasterKey();
    mockLoginUser.mockResolvedValueOnce(makeTokenResponse("old.access", "old.refresh", 900));
    await login("u@x.com", "pass", masterKey);

    let resolveRefresh!: (tokens: AuthTokenResponse) => void;
    mockRefreshSession.mockImplementationOnce(() => new Promise((resolve) => {
      resolveRefresh = resolve;
    }));
    const refreshing = refresh(masterKey);
    await vi.waitFor(() => expect(mockRefreshSession).toHaveBeenCalledOnce());
    const loggingOut = logout();
    resolveRefresh(makeTokenResponse("new.access", "new.refresh", 900));

    const [refreshResult] = await Promise.allSettled([refreshing, loggingOut]);
    expect(refreshResult.status).toBe("rejected");
    expect(getSessionStatus()).toBe("unauthenticated");
    expect(fakeAuthSession.peek("primary")).toBeUndefined();
  });
});
