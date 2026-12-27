/**
 * Client auth session (ADR-0012).
 *
 * INV-AUTH-06: the access JWT lives in memory only; the authSession record holds the sealed refresh token and
 * nothing else.
 * INV-AUTH-07: every operation that touches a token is given the master key by its caller. The key is never kept
 * here and no timer refreshes in the background, so nothing happens while the space is locked.
 *
 * Unlocking the space is crypto/keyManagement.ts; the managed AI call is ai/orchestration.ts.
 */

import { create } from "zustand";
import { seal, open } from "@/crypto/envelope.ts";
import type { MasterKey } from "@/crypto/envelope.ts";
import { loginUser, registerUser, refreshSession, EdgeAuthError } from "@/edge/edgeClient.ts";
import { db } from "@/db/schema.ts";

/**
 * "locked": the sealed refresh token is on the device but the access token was lost with the page;
 * restoreSession() brings it back.
 */
type SessionStatus = "unauthenticated" | "authenticated" | "locked";

type SessionState = {
  status: SessionStatus;
  /** In memory only, never persisted (INV-AUTH-06). */
  accessToken: string | null;
  /** Epoch milliseconds. */
  accessTokenExpiresAt: number | null;
};

type SessionActions = {
  _setAuthenticated: (accessToken: string, expiresAt: number) => void;
  _clearInMemory: () => void;
  _lockInMemory: () => void;
};

/** Not exported (CWE-668): the functions below are the way in. */
const _sessionStore = create<SessionState & SessionActions>()((set) => ({
  status: "unauthenticated",
  accessToken: null,
  accessTokenExpiresAt: null,

  _setAuthenticated: (accessToken, expiresAt) =>
    set({ status: "authenticated", accessToken, accessTokenExpiresAt: expiresAt }),

  _clearInMemory: () =>
    set({ status: "unauthenticated", accessToken: null, accessTokenExpiresAt: null }),

  _lockInMemory: () =>
    set((state) => ({
      status: state.status === "authenticated" ? "locked" : "unauthenticated",
      accessToken: null,
      accessTokenExpiresAt: null,
    })),
}));

export function useSessionStatus(): SessionStatus {
  return _sessionStore((state) => state.status);
}

const AUTH_SESSION_ID = "primary";
const REFRESH_THRESHOLD_MS = 30_000;

function encodeRefreshToken(token: string): Uint8Array {
  return new TextEncoder().encode(token);
}

function decodeRefreshToken(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

async function sealAndStoreRefreshToken(
  refreshToken: string,
  masterKey: MasterKey
): Promise<void> {
  const plaintext = encodeRefreshToken(refreshToken);
  let envelope;
  try {
    envelope = await seal(plaintext, masterKey);
  } finally {
    plaintext.fill(0);
  }
  await db.authSession.put({
    id: AUTH_SESSION_ID,
    refreshCiphertext: envelope.ciphertext,
    refreshIv: envelope.iv,
  });
}

async function readAndUnsealRefreshToken(
  masterKey: MasterKey
): Promise<string | null> {
  const record = await db.authSession.get(AUTH_SESSION_ID);
  if (record === undefined) {
    return null;
  }
  const plaintext = await open(
    { ciphertext: record.refreshCiphertext, iv: record.refreshIv },
    masterKey
  );
  try {
    return decodeRefreshToken(plaintext);
  } finally {
    plaintext.fill(0);
  }
}

function setInMemoryToken(accessToken: string, expiresIn: number): void {
  const expiresAt = Date.now() + expiresIn * 1_000;
  _sessionStore.getState()._setAuthenticated(accessToken, expiresAt);
}

/** Gives no session: the caller follows with login(). Throws EdgeAuthError, 409 when the email is taken. */
export async function register(email: string, password: string): Promise<void> {
  await registerUser(email, password);
}

export async function login(
  email: string,
  password: string,
  masterKey: MasterKey
): Promise<void> {
  const tokens = await loginUser(email, password);
  await sealAndStoreRefreshToken(tokens.refresh_token, masterKey);
  setInMemoryToken(tokens.access_token, tokens.expires_in);
}

/**
 * The edge rotates the token: the one sent is dead as soon as it answers, so the new one is sealed at once. A 401
 * means the session is over for good: the record is deleted and the user logs in again. Throws when there is no
 * record.
 */
let refreshInFlight: Promise<void> | null = null;
let refreshAbortController: AbortController | null = null;
let sessionGeneration = 0;

export function refresh(masterKey: MasterKey): Promise<void> {
  if (refreshInFlight != null) return refreshInFlight;
  const controller = new AbortController();
  const generation = sessionGeneration;
  refreshAbortController = controller;
  const pending = performRefresh(masterKey, generation, controller.signal).finally(() => {
    if (refreshInFlight === pending) {
      refreshInFlight = null;
      refreshAbortController = null;
    }
  });
  refreshInFlight = pending;
  return pending;
}

async function performRefresh(masterKey: MasterKey, generation: number, signal: AbortSignal): Promise<void> {
  const storedRefreshToken = await readAndUnsealRefreshToken(masterKey);
  if (storedRefreshToken === null) {
    _sessionStore.getState()._clearInMemory();
    throw new Error("no authSession record — re-login required");
  }

  let tokens;
  try {
    tokens = await refreshSession(storedRefreshToken, signal);
  } catch (err) {
    if (err instanceof EdgeAuthError && err.status === 401) {
      _sessionStore.getState()._clearInMemory();
      await db.authSession.delete(AUTH_SESSION_ID);
    }
    throw err;
  }

  if (generation !== sessionGeneration || signal.aborted) {
    throw new DOMException("session changed during refresh", "AbortError");
  }

  await sealAndStoreRefreshToken(tokens.refresh_token, masterKey);
  if (generation !== sessionGeneration || signal.aborted) {
    throw new DOMException("session changed during refresh", "AbortError");
  }
  setInMemoryToken(tokens.access_token, tokens.expires_in);
}

/** The access token to send, refreshed first when it is about to expire. A failed refresh reaches the caller. */
export async function getAccessToken(masterKey: MasterKey): Promise<string> {
  const { accessToken, accessTokenExpiresAt } = _sessionStore.getState();

  const nearExpiry =
    accessTokenExpiresAt !== null &&
    accessTokenExpiresAt - Date.now() < REFRESH_THRESHOLD_MS;

  if (accessToken === null || nearExpiry) {
    await refresh(masterKey);
  }

  const fresh = _sessionStore.getState().accessToken;
  if (fresh === null) {
    throw new Error("access token unavailable after refresh attempt");
  }
  return fresh;
}

/**
 * Gets an access token back after a reload, once the space is open. No record is not an error: the status says
 * "unauthenticated".
 * A wrong key, a tampered record or an edge failure throws.
 */
export async function restoreSession(masterKey: MasterKey): Promise<void> {
  const record = await db.authSession.get(AUTH_SESSION_ID);
  if (record === undefined) {
    _sessionStore.getState()._clearInMemory();
    return;
  }

  await refresh(masterKey);
}

/** The edge has no logout route: the abandoned refresh token dies at its expiry. */
export async function logout(): Promise<void> {
  sessionGeneration += 1;
  refreshAbortController?.abort();
  _sessionStore.getState()._clearInMemory();
  const pendingRefresh = refreshInFlight;
  if (pendingRefresh != null) {
    try {
      await pendingRefresh;
    } catch {
      // Logging out wins, whatever the refresh gave.
    }
    _sessionStore.getState()._clearInMemory();
  }
  await db.authSession.delete(AUTH_SESSION_ID);
}

/** The sealed refresh token stays, so the session comes back at the next unlock. */
export function lockSession(): void {
  sessionGeneration += 1;
  refreshAbortController?.abort();
  _sessionStore.getState()._lockInMemory();
}

export function getSessionStatus(): SessionStatus {
  return _sessionStore.getState().status;
}

// For session.test.ts only: the store itself is not exported (CWE-668).

export function __resetSessionForTest(
  overrides: Partial<SessionState> = {}
): void {
  sessionGeneration += 1;
  refreshAbortController?.abort();
  refreshAbortController = null;
  refreshInFlight = null;
  _sessionStore.setState({
    status: "unauthenticated",
    accessToken: null,
    accessTokenExpiresAt: null,
    ...overrides,
  });
}

export function __getSessionStateForTest(): SessionState {
  const { status, accessToken, accessTokenExpiresAt } =
    _sessionStore.getState();
  return { status, accessToken, accessTokenExpiresAt };
}
