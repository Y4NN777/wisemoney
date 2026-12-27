/**
 * Calls to the edge (ARCHITECTURE §3, managed mode; INV-AUTH-01/02/03). Nothing else in the client calls it.
 * Responses are never logged: they carry tokens (INV-AUTH-06).
 */

export type AuthTokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number; // seconds until access token expiry
};

type CredentialsRequest = {
  email: string;
  password: string;
};

type RefreshRequest = {
  refresh_token: string;
};

/** `status` tells an expired or revoked token (401: log in again) from an outage. */
export class EdgeAuthError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "EdgeAuthError";
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 30_000;

function baseUrl(): string {
  // Read at each call, so a test can set it.
  const raw: string = import.meta.env.VITE_EDGE_BASE_URL ?? "";
  const url = raw.replace(/\/$/, "");

  // CWE-319: refuses plain HTTP outside development and tests, whichever screen the call comes from.
  const mode: string = import.meta.env.MODE ?? "";
  if (mode !== "test" && mode !== "development") {
    if (!url.startsWith("https://")) {
      throw new Error("VITE_EDGE_BASE_URL must use HTTPS outside dev/test");
    }
  }

  return url;
}

async function post<TBody, TResponse>(
  path: string,
  body: TBody,
  authorization?: string,
  signal?: AbortSignal,
): Promise<TResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (authorization !== undefined) {
    headers["Authorization"] = `Bearer ${authorization}`;
  }

  const response = await fetch(`${baseUrl()}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: signal == null
      ? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      : AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
  });

  if (!response.ok) {
    let message = response.statusText;
    try {
      const errBody = (await response.json()) as { message?: string };
      if (typeof errBody.message === "string") {
        message = errBody.message;
      }
    } catch {
      // The body is not JSON: the status text stands.
    }
    throw new EdgeAuthError(response.status, message);
  }

  return (await response.json()) as TResponse;
}

function parseAuthTokenResponse(value: unknown): AuthTokenResponse {
  if (typeof value !== "object" || value === null) {
    throw new EdgeAuthError(502, "invalid authentication response from edge");
  }
  const response = value as Record<string, unknown>;
  if (
    typeof response.access_token !== "string" || response.access_token.length === 0 ||
    typeof response.refresh_token !== "string" || response.refresh_token.length === 0 ||
    response.token_type !== "Bearer" ||
    typeof response.expires_in !== "number" ||
    !Number.isSafeInteger(response.expires_in) ||
    response.expires_in <= 0
  ) {
    throw new EdgeAuthError(502, "invalid authentication response from edge");
  }
  return response as AuthTokenResponse;
}

/** 201 without a token: the caller follows with a login. 409 when the email is taken. */
export async function registerUser(
  email: string,
  password: string
): Promise<void> {
  const body: CredentialsRequest = { email, password };
  await post<CredentialsRequest, unknown>("/v1/auth/register", body);
}

export async function loginUser(
  email: string,
  password: string
): Promise<AuthTokenResponse> {
  const body: CredentialsRequest = { email, password };
  return parseAuthTokenResponse(await post<CredentialsRequest, unknown>("/v1/auth/login", body));
}

/** The token sent is dead once this succeeds. A 401 means the session is over: the caller clears it. */
export async function refreshSession(
  refreshToken: string,
  signal?: AbortSignal,
): Promise<AuthTokenResponse> {
  const body: RefreshRequest = { refresh_token: refreshToken };
  return parseAuthTokenResponse(await post<RefreshRequest, unknown>("/v1/auth/refresh", body, undefined, signal));
}

type AiProxyResponse = {
  content: string;
  provider: string;
};

function parseAiProxyResponse(value: unknown): AiProxyResponse {
  if (typeof value !== "object" || value === null) {
    throw new EdgeAuthError(502, "invalid AI response from edge");
  }
  const response = value as Record<string, unknown>;
  if (
    typeof response.content !== "string" || response.content.trim().length === 0 ||
    typeof response.provider !== "string" || response.provider.trim().length === 0
  ) {
    throw new EdgeAuthError(502, "invalid AI response from edge");
  }
  return { content: response.content, provider: response.provider };
}

/**
 * 401: the caller refreshes once and tries again. 503: every provider is down (INV-PROXY-04). 400: the payload
 * went over the redacted ceiling (ARCHITECTURE §10a).
 */
export async function postAiProxy(args: {
  accessToken: string;
  feature: string;
  taskType: string;
  payload: unknown;
  prompt?: string;
}): Promise<AiProxyResponse> {
  const { accessToken, feature, taskType, payload, prompt } = args;

  const extraHeaders: Record<string, string> = {
    "X-Egress-Level": "redacted",
    "X-Feature": feature,
  };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${accessToken}`,
    ...extraHeaders,
  };

  const response = await fetch(`${baseUrl()}/v1/ai/proxy`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      task_type: taskType,
      payload,
      ...(prompt === undefined ? {} : { prompt }),
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    let message = response.statusText;
    try {
      const errBody = (await response.json()) as { message?: string };
      if (typeof errBody.message === "string") {
        message = errBody.message;
      }
    } catch {
      // The body is not JSON: the status text stands.
    }
    throw new EdgeAuthError(response.status, message);
  }

  return parseAiProxyResponse(await response.json());
}
