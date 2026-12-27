/**
 * Sends an AI request by one of two routes (ARCHITECTURE §3): the managed edge, redacted aggregates only, or
 * straight to the provider with the user's own key (INV-AUTH-05).
 *
 * NFR-MOD-02: the only module that knows providers; screens go through the pillars.
 * INV-PROXY-04: when every provider fails, the caller is told so; an answer is never made up.
 * INV-KEY-02: the user's key is opened in memory for the one call, never sent to the edge or logged.
 */

import type { EgressContext } from "@/consent/redaction.ts";
import { toRedacted } from "@/consent/redaction.ts";
import { getAccessToken, refresh } from "@/auth/session.ts";
import { postAiProxy, EdgeAuthError } from "@/edge/edgeClient.ts";
import type { MasterKey } from "@/crypto/envelope.ts";
import { decryptBYOKey } from "@/crypto/keyManagement.ts";

export type TaskType = "reasoning" | "classification" | "teaching" | "summarization";

export type AIMode = "managed" | "byo";

export type NormalizedAIResponse = {
  text: string;
  featureId: string;
  taskType: TaskType;
  provider: string;
};

/** Every provider failed (INV-PROXY-04). */
export type ProviderUnavailableSignal = {
  unavailable: true;
  taskType: TaskType;
  message: string;
};

export type AIResult = NormalizedAIResponse | ProviderUnavailableSignal;

export const MAX_AI_PROMPT_LENGTH = 4000;
const DIRECT_PROVIDER_TIMEOUT_MS = 30_000;

/**
 * Managed: a 401 is refreshed and tried once more, never in a loop. Own key: each provider of the task's list is
 * tried in turn.
 * Either way, a ProviderUnavailableSignal when none answers (INV-PROXY-04). The master key is passed in, never
 * kept (INV-AUTH-07).
 */
// The order of preference per task (FR-AIORCH-03), its own and not the edge's: here it is the user's keys that decide what exists.

type ProviderRoute = {
  provider: string;
  model: string;
  baseURL: string;
};

const byoRouting: Record<TaskType, ProviderRoute[]> = {
  reasoning: [
    { provider: "gemini", model: "gemini-3.6-flash", baseURL: "https://generativelanguage.googleapis.com" },
    { provider: "openai", model: "gpt-4o", baseURL: "https://api.openai.com" },
    { provider: "openrouter", model: "openai/gpt-4o", baseURL: "https://openrouter.ai/api" },
    { provider: "deepseek", model: "deepseek-v4-flash", baseURL: "https://api.deepseek.com" },
  ],
  classification: [
    { provider: "deepseek", model: "deepseek-v4-flash", baseURL: "https://api.deepseek.com" },
    { provider: "gemini", model: "gemini-3.6-flash", baseURL: "https://generativelanguage.googleapis.com" },
    { provider: "openrouter", model: "openai/gpt-4o-mini", baseURL: "https://openrouter.ai/api" },
    { provider: "openai", model: "gpt-4o-mini", baseURL: "https://api.openai.com" },
  ],
  teaching: [
    { provider: "openai", model: "gpt-4o", baseURL: "https://api.openai.com" },
    { provider: "gemini", model: "gemini-3.6-flash", baseURL: "https://generativelanguage.googleapis.com" },
    { provider: "openrouter", model: "openai/gpt-4o", baseURL: "https://openrouter.ai/api" },
    { provider: "deepseek", model: "deepseek-v4-flash", baseURL: "https://api.deepseek.com" },
  ],
  summarization: [
    { provider: "gemini", model: "gemini-3.6-flash", baseURL: "https://generativelanguage.googleapis.com" },
    { provider: "openai", model: "gpt-4o-mini", baseURL: "https://api.openai.com" },
    { provider: "openrouter", model: "openai/gpt-4o-mini", baseURL: "https://openrouter.ai/api" },
    { provider: "deepseek", model: "deepseek-v4-flash", baseURL: "https://api.deepseek.com" },
  ],
};

async function callProviderDirect(
  route: ProviderRoute,
  apiKey: string,
  payload: EgressContext,
  taskType: string,
  featureId: string,
  prompt?: string
): Promise<AIResult> {
  let url: string;
  let body: unknown;

  switch (route.provider) {
    case "gemini": {
      url = `${route.baseURL}/v1beta/models/${route.model}:generateContent`;
      body = {
        contents: [{ parts: [{ text: providerInput(payload, prompt) }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
      };
      break;
    }
    case "openai":
    case "openrouter":
    case "deepseek": {
      url = `${route.baseURL}/v1/chat/completions`;
      body = {
        model: route.model,
        messages: [
          { role: "system", content: "You are a helpful financial assistant." },
          { role: "user", content: providerInput(payload, prompt) },
        ],
        temperature: 0.7,
        max_tokens: 1024,
      };
      break;
    }
    default:
      return {
        unavailable: true,
        taskType: taskType as TaskType,
        message: `Unknown provider: ${route.provider}`,
      };
  }

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(route.provider === "gemini"
        ? { "x-goog-api-key": apiKey }
        : { Authorization: `Bearer ${apiKey}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(DIRECT_PROVIDER_TIMEOUT_MS),
  });

  if (!resp.ok) {
    throw new Error(`${route.provider} returned status ${resp.status}`);
  }

  const data = (await resp.json()) as Record<string, unknown>;
  let text = "";

  if (route.provider === "gemini") {
    const candidates = data.candidates as Array<Record<string, unknown>> | undefined;
    const content = candidates?.[0]?.content as Record<string, unknown> | undefined;
    const parts = content?.parts as Array<Record<string, unknown>> | undefined;
    text = parts?.map((p) => { const t = p.text as string | undefined; return t ?? ""; }).join("") ?? "";
  } else {
    const choices = data.choices as Array<Record<string, unknown>> | undefined;
    const message = choices?.[0]?.message as Record<string, unknown> | undefined;
    const content = message?.content;
    text = typeof content === "string" ? content : "";
  }

  if (text.trim() === "") {
    throw new Error(`${route.provider} returned an empty response`);
  }

  return { text, featureId, taskType: taskType as TaskType, provider: route.provider };
}

function providerInput(payload: EgressContext, prompt?: string): string {
  return JSON.stringify(prompt == null || prompt.trim() === ""
    ? { context: payload }
    : { context: payload, prompt: prompt.trim() });
}

export async function submit(
  egressContext: EgressContext,
  taskType: TaskType,
  mode: AIMode,
  featureId: string,
  masterKey: MasterKey,
  prompt?: string
): Promise<AIResult> {
  const normalizedPrompt = prompt?.trim();
  if (normalizedPrompt != null && normalizedPrompt.length > MAX_AI_PROMPT_LENGTH) {
    throw new Error(`AI prompt exceeds ${MAX_AI_PROMPT_LENGTH} characters`);
  }
  if (mode === "byo") {
    const chain = byoRouting[taskType];
    if (chain == null || chain.length === 0) {
      return {
        unavailable: true,
        taskType,
        message: `No provider configured for ${taskType} in BYO-key mode.`,
      };
    }

    let lastErr: Error | null = null;
    const triedProviders = new Set<string>();
    for (let i = 0; i < chain.length; i++) {
      const route = chain[i]!;
      if (triedProviders.has(route.provider)) continue;
      triedProviders.add(route.provider);
      try {
        const apiKey = await decryptBYOKey(route.provider, masterKey);
        const result = await callProviderDirect(route, apiKey, egressContext, taskType, featureId, normalizedPrompt);
        return result;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
      }
    }

    return {
      unavailable: true,
      taskType,
      message: lastErr != null
        ? `AI temporarily unavailable: ${lastErr.message}`
        : "AI is temporarily unavailable. Your financial data is unaffected.",
    };
  }

  const accessToken = await getAccessToken(masterKey);

  // Redacted whatever the consent says: full detail only goes out with the user's own key (ADR-0011).
  const effectivePayload = toRedacted(egressContext);

  const callProxy = async (token: string): Promise<AIResult> => {
    try {
      // exactOptionalPropertyTypes refuses `prompt: undefined`, so the key is left out.
      const proxyArgs = {
        accessToken: token,
        feature: featureId,
        taskType,
        payload: effectivePayload,
        ...(normalizedPrompt == null || normalizedPrompt === "" ? {} : { prompt: normalizedPrompt }),
      };
      const resp = await postAiProxy(proxyArgs);
      return { text: resp.content, featureId, taskType, provider: resp.provider };
    } catch (err) {
      if (err instanceof EdgeAuthError && err.status === 503) {
        return {
          unavailable: true,
          taskType,
          message:
            "AI is temporarily unavailable. Your financial data is unaffected.",
        };
      }
      throw err;
    }
  };

  try {
    return await callProxy(accessToken);
  } catch (err) {
    if (err instanceof EdgeAuthError && err.status === 401) {
      await refresh(masterKey);
      const freshToken = await getAccessToken(masterKey);
      // A second 401 reaches the caller, so there is no loop (RFC 6749 §6, M-AUTH-05).
      return await callProxy(freshToken);
    }
    throw err;
  }
}
