/**
 * What may leave the device for an AI provider, by consent level.
 *
 * INV-EGR-01, the redacted ceiling: totals per category, income and expense totals, net cash flow, budget and goal
 * percentages, trends. Never an amount, a date, a merchant or a note of one movement (FR-CONSENT-07).
 * INV-EGR-02: full detail only for the feature that was granted it.
 * INV-EGR-03: in managed mode the edge enforces the shape and this is a second barrier; with the user's own key it
 * is the only one.
 * NFR-MOD-03: contextBuilder.ts passes every context through shapeEgress() before it is sent.
 */

import { getConsentLevel } from "./consentStore.ts";

/** The redacted ceiling (INV-EGR-01): no single movement. */
export type RedactedEgressContext = {
  periodTotalsPerCategory: Record<string, { minorUnits: number; currency: string }>;
  totalIncome: { minorUnits: number; currency: string };
  totalExpenses: { minorUnits: number; currency: string };
  netCashFlow: { minorUnits: number; currency: string };
  /** Budget status as a percentage per budget id. */
  budgetStatusPercent: Record<string, number>;
  /** Goal progress as a percentage per goal id. */
  goalProgressPercent: Record<string, number>;
  trendDirection: Record<string, "up" | "down" | "stable">;
};

/** Only sent with the user's own key, once consent is FullGranted. */
export type FullEgressContext = RedactedEgressContext & {
  transactions: Array<{
    id: string;
    timestamp: number;
    amount: { minorUnits: number; currency: string };
    categoryId: string;
    note: string;
  }>;
};

export type EgressContext = RedactedEgressContext | FullEgressContext;

/** Drops what only a full context has, whatever the caller already did (INV-EGR-01). */
export function toRedacted(ctx: EgressContext): RedactedEgressContext {
  // The kept fields are named one by one, so a field added later stays out until it is added here.
  const {
    periodTotalsPerCategory,
    totalIncome,
    totalExpenses,
    netCashFlow,
    budgetStatusPercent,
    goalProgressPercent,
    trendDirection,
  } = ctx;

  return {
    periodTotalsPerCategory,
    totalIncome,
    totalExpenses,
    netCashFlow,
    budgetStatusPercent,
    goalProgressPercent,
    trendDirection,
  };
}

/**
 * The one gate for every context that leaves the device. Every nested value is rebuilt, not copied: an unexpected
 * field cannot pass.
 */
export function shapeEgress(
  featureId: string,
  rawContext: unknown
): EgressContext {
  const level = getConsentLevel(featureId);

  if (level === "FullGranted") {
    const full = extractFull(rawContext);
    if (full !== null) return full;
  }

  return extractRedacted(rawContext);
}

function extractFull(ctx: unknown): FullEgressContext | null {
  if (typeof ctx !== "object" || ctx === null) return null;
  const raw = ctx as Record<string, unknown>;
  if (!Array.isArray(raw.transactions)) return null;

  const transactions: FullEgressContext["transactions"] = [];
  for (const value of raw.transactions) {
    if (typeof value !== "object" || value === null) return null;
    const transaction = value as Record<string, unknown>;
    if (
      typeof transaction.id !== "string" || transaction.id.length === 0 ||
      typeof transaction.timestamp !== "number" || !Number.isSafeInteger(transaction.timestamp) ||
      typeof transaction.categoryId !== "string" ||
      typeof transaction.note !== "string"
    ) return null;

    const amount = sanitizeRequiredMoney(transaction.amount);
    if (amount === null) return null;
    transactions.push({
      id: transaction.id,
      timestamp: transaction.timestamp,
      amount,
      categoryId: transaction.categoryId,
      note: transaction.note,
    });
  }

  return { ...extractRedacted(raw), transactions };
}

function sanitizeRequiredMoney(value: unknown): { minorUnits: number; currency: string } | null {
  if (typeof value !== "object" || value === null) return null;
  const money = value as Record<string, unknown>;
  if (
    typeof money.minorUnits !== "number" || !Number.isSafeInteger(money.minorUnits) ||
    typeof money.currency !== "string" || !/^[A-Z]{3}$/.test(money.currency)
  ) return null;
  return { minorUnits: money.minorUnits, currency: money.currency };
}

function extractRedacted(ctx: unknown): RedactedEgressContext {
  if (typeof ctx !== "object" || ctx == null) {
    return emptyRedacted();
  }

  const r = ctx as Record<string, unknown>;
  const fallbackCurrency = readCurrency(r.totalIncome) ??
    readCurrency(r.totalExpenses) ??
    readCurrency(r.netCashFlow) ??
    "XOF";
  return {
    periodTotalsPerCategory: sanitizeMoneyRecord(r.periodTotalsPerCategory),
    totalIncome: sanitizeMoney(r.totalIncome, fallbackCurrency),
    totalExpenses: sanitizeMoney(r.totalExpenses, fallbackCurrency),
    netCashFlow: sanitizeMoney(r.netCashFlow, fallbackCurrency),
    budgetStatusPercent: sanitizeNumberRecord(r.budgetStatusPercent),
    goalProgressPercent: sanitizeNumberRecord(r.goalProgressPercent),
    trendDirection: sanitizeTrendRecord(r.trendDirection),
  };
}

function readCurrency(value: unknown): string | null {
  if (typeof value !== "object" || value == null || !("currency" in value)) return null;
  const currency = (value as { currency?: unknown }).currency;
  return typeof currency === "string" && /^[A-Z]{3}$/.test(currency) ? currency : null;
}

function sanitizeMoney(value: unknown, fallbackCurrency: string): { minorUnits: number; currency: string } {
  if (typeof value !== "object" || value == null) {
    return { minorUnits: 0, currency: fallbackCurrency };
  }
  const candidate = value as { minorUnits?: unknown; currency?: unknown };
  return {
    minorUnits: typeof candidate.minorUnits === "number" && Number.isSafeInteger(candidate.minorUnits)
      ? candidate.minorUnits
      : 0,
    currency: typeof candidate.currency === "string" && /^[A-Z]{3}$/.test(candidate.currency)
      ? candidate.currency
      : fallbackCurrency,
  };
}

function sanitizeMoneyRecord(value: unknown): Record<string, { minorUnits: number; currency: string }> {
  if (typeof value !== "object" || value == null || Array.isArray(value)) return {};
  const result: Record<string, { minorUnits: number; currency: string }> = {};
  for (const [key, amount] of Object.entries(value)) {
    const currency = readCurrency(amount);
    if (currency != null) result[key] = sanitizeMoney(amount, currency);
  }
  return result;
}

function sanitizeNumberRecord(value: unknown): Record<string, number> {
  if (typeof value !== "object" || value == null || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [key, number] of Object.entries(value)) {
    if (typeof number === "number" && Number.isFinite(number)) result[key] = number;
  }
  return result;
}

function sanitizeTrendRecord(value: unknown): Record<string, "up" | "down" | "stable"> {
  if (typeof value !== "object" || value == null || Array.isArray(value)) return {};
  const result: Record<string, "up" | "down" | "stable"> = {};
  for (const [key, trend] of Object.entries(value as Record<string, unknown>)) {
    if (trend === "up" || trend === "down" || trend === "stable") result[key] = trend;
  }
  return result;
}

function emptyRedacted(): RedactedEgressContext {
  return {
    periodTotalsPerCategory: {},
    totalIncome: { minorUnits: 0, currency: "XOF" },
    totalExpenses: { minorUnits: 0, currency: "XOF" },
    netCashFlow: { minorUnits: 0, currency: "XOF" },
    budgetStatusPercent: {},
    goalProgressPercent: {},
    trendDirection: {},
  };
}
