import type { MoneyDTO } from "./financialStateTypes.ts";

export function zeroMoney(currency: string): MoneyDTO {
  return { minorUnits: 0, currency };
}

export function addMoney(a: MoneyDTO, b: MoneyDTO): MoneyDTO {
  if (a.currency !== b.currency) {
    return a;
  }
  const minorUnits = a.minorUnits + b.minorUnits;
  if (!Number.isSafeInteger(minorUnits)) throw new Error("Money addition exceeds the safe integer range");
  return { minorUnits, currency: a.currency };
}

export function subMoney(a: MoneyDTO, b: MoneyDTO): MoneyDTO {
  if (a.currency !== b.currency) {
    return a;
  }
  const minorUnits = a.minorUnits - b.minorUnits;
  if (!Number.isSafeInteger(minorUnits)) throw new Error("Money subtraction exceeds the safe integer range");
  return { minorUnits, currency: a.currency };
}

export function positiveMoney(amount: MoneyDTO): MoneyDTO {
  return { minorUnits: Math.abs(amount.minorUnits), currency: amount.currency };
}

export function percentage(part: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((part / total) * 10000) / 100;
}
