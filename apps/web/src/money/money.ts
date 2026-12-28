/**
 * INV-MON-01: an amount is whole minor units and an ISO 4217 code, never a float: EUR 12.34 is { minorUnits: 1234,
 * currency: "EUR" }.
 */
export type Money = {
  readonly minorUnits: number;
  readonly currency: string;
};

/** To call wherever an amount comes in from outside (INV-MON-01). */
function assertValidMoney(value: unknown): asserts value is Money {
  if (
    typeof value !== "object" ||
    value === null ||
    !("minorUnits" in value) ||
    !("currency" in value)
  ) {
    throw new TypeError("Money: expected { minorUnits, currency }");
  }
  const { minorUnits, currency } = value as Record<string, unknown>;
  if (
    typeof minorUnits !== "number" ||
    !Number.isSafeInteger(minorUnits)
  ) {
    throw new TypeError(
      `Money: minorUnits must be a safe integer, got ${String(minorUnits)}`
    );
  }
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    throw new TypeError(
      `Money: currency must be a 3-letter ISO-4217 code, got ${String(currency)}`
    );
  }
}

/** Half to even (2.5 → 2, 3.5 → 4), so repeated conversions do not drift upwards. */
const fractionDigitsCache = new Map<string, number>();

export function currencyFractionDigits(currency: string): number {
  const cached = fractionDigitsCache.get(currency);
  if (cached != null) return cached;
  assertValidMoney({ minorUnits: 0, currency });
  let digits = 2;
  try {
    digits = new Intl.NumberFormat("en", { style: "currency", currency })
      .resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    // ISO-like private/test codes retain the conventional two-digit fallback.
  }
  fractionDigitsCache.set(currency, digits);
  return digits;
}

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

function parsePositiveDecimal(value: string): { numerator: bigint; denominator: bigint } {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) {
    throw new Error(`convertMoney: invalid rate string "${value}"`);
  }
  const [whole = "0", fraction = ""] = normalized.split(".");
  const numerator = BigInt(`${whole}${fraction}`);
  if (numerator <= 0n) {
    throw new Error(`convertMoney: invalid rate string "${value}"`);
  }
  return { numerator, denominator: pow10(fraction.length) };
}

function divideHalfEven(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error("divideHalfEven: denominator must be positive");
  const sign = numerator < 0n ? -1n : 1n;
  const absolute = numerator < 0n ? -numerator : numerator;
  const quotient = absolute / denominator;
  const remainder = absolute % denominator;
  const doubled = remainder * 2n;
  const rounded = doubled < denominator || (doubled === denominator && quotient % 2n === 0n)
    ? quotient
    : quotient + 1n;
  return rounded * sign;
}

/** The rate is a decimal string (INV-MON-01) from the device's own table, never from the network (INV-MON-03). */
export function convertMoney(
  amount: Money,
  toCode: string,
  rateStr: string,
  inverse = false
): Money {
  assertValidMoney(amount);
  assertValidMoney({ minorUnits: 0, currency: toCode });
  if (amount.currency === toCode) return { ...amount };

  const rate = parsePositiveDecimal(rateStr);
  const sourceScale = pow10(currencyFractionDigits(amount.currency));
  const targetScale = pow10(currencyFractionDigits(toCode));
  const numerator = BigInt(amount.minorUnits) * targetScale *
    (inverse ? rate.denominator : rate.numerator);
  const denominator = sourceScale *
    (inverse ? rate.numerator : rate.denominator);
  const converted = divideHalfEven(numerator, denominator);
  const result = Number(converted);
  if (!Number.isSafeInteger(result)) {
    throw new Error("convertMoney: conversion overflow");
  }
  return { minorUnits: result, currency: toCode };
}

function displayLocale(locale?: string): string | undefined {
  return locale ?? (typeof document === "undefined" ? undefined : document.documentElement.lang || undefined);
}

/**
 * An amount as written into files (CSV, spreadsheet, calendar): the platform's own form, with a
 * hyphen-minus that other programs read as a negative number.
 */
export function formatMoneyPlain(
  amount: Money,
  locale?: string
): string {
  assertValidMoney(amount);
  const digits = currencyFractionDigits(amount.currency);
  return new Intl.NumberFormat(displayLocale(locale), {
    style: "currency",
    currency: amount.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount.minorUnits / 10 ** digits);
}

const MINUS_SIGN = "\u2212";

/** An amount as shown on screen: a negative carries a true minus sign, everywhere the same. */
export function formatMoney(
  amount: Money,
  locale?: string
): string {
  return formatMoneyPlain(amount, locale).replace("-", MINUS_SIGN);
}

/** A flow with its direction: "+" for money in, a minus sign for money out, nothing for zero. */
export function formatSignedMoney(amount: Money, locale?: string): string {
  const absolute = formatMoney({ minorUnits: Math.abs(amount.minorUnits), currency: amount.currency }, locale);
  if (amount.minorUnits === 0) return absolute;
  return `${amount.minorUnits > 0 ? "+" : MINUS_SIGN}${absolute}`;
}

/** An amount in two pieces, for a screen that prints the currency smaller; in the order the language wants. */
export function moneyParts(amount: Money, locale?: string): { number: string; currency: string; currencyFirst: boolean } {
  assertValidMoney(amount);
  const digits = currencyFractionDigits(amount.currency);
  const parts = new Intl.NumberFormat(displayLocale(locale), {
    style: "currency",
    currency: amount.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).formatToParts(amount.minorUnits / 10 ** digits);
  const firstOf = (type: Intl.NumberFormatPartTypes) => parts.findIndex((part) => part.type === type);
  return {
    number: parts.filter((part) => part.type !== "currency" && part.type !== "literal").map((part) => part.value).join("").replace("-", MINUS_SIGN),
    currency: parts[firstOf("currency")]?.value ?? amount.currency,
    currencyFirst: firstOf("currency") < firstOf("integer"),
  };
}

/** The currency as amounts print it ("F CFA", "€"), for labels and input adornments. */
export function currencyLabel(currency: string, locale?: string): string {
  assertValidMoney({ minorUnits: 0, currency });
  const part = new Intl.NumberFormat(displayLocale(locale), { style: "currency", currency })
    .formatToParts(0)
    .find((candidate) => candidate.type === "currency");
  return part?.value ?? currency;
}

/** The empty-amount hint for an input: "0" for a currency without decimals, never "0.00". */
export function amountPlaceholder(currency: string, locale?: string): string {
  const digits = currencyFractionDigits(currency);
  return new Intl.NumberFormat(displayLocale(locale), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }).format(0);
}

/** An amount as the user would type it back into an input: no grouping, no decimals for a currency without them. */
export function majorUnitsInput(amount: Money): string {
  const digits = currencyFractionDigits(amount.currency);
  return digits === 0 ? String(amount.minorUnits) : (amount.minorUnits / 10 ** digits).toFixed(digits);
}

export function parseMajorUnits(input: string, currency: string): number | null {
  const digits = currencyFractionDigits(currency);
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const [whole = "0", fraction = ""] = normalized.split(".");
  if (fraction.length > digits) return null;
  const value = BigInt(whole) * pow10(digits) + BigInt(fraction.padEnd(digits, "0") || "0");
  const result = Number(value);
  return Number.isSafeInteger(result) ? result : null;
}

export function currencyInputStep(currency: string): string {
  const digits = currencyFractionDigits(currency);
  return digits === 0 ? "1" : `0.${"0".repeat(digits - 1)}1`;
}
