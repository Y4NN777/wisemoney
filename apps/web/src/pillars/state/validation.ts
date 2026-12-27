import type { MoneyDTO } from "@/domain/financialState.ts";

export function uuid(): string {
  return crypto.randomUUID();
}

export function nowMs(): number {
  return Date.now();
}

export type ValidationErrorDetail = {
  field: string;
  message: string;
};

function validateCurrency(field: string, currency: string, errors: ValidationErrorDetail[]): void {
  if (!/^[A-Z]{3}$/.test(currency)) {
    errors.push({ field, message: "Must be ISO-4217" });
  }
}

export function validateMoney(
  field: string,
  amount: MoneyDTO,
  errors: ValidationErrorDetail[],
  options: { positive?: boolean } = {}
): void {
  if (!Number.isSafeInteger(amount.minorUnits)) {
    errors.push({ field, message: "Must be a safe integer (INV-MON-01)" });
  }
  if (options.positive === true && amount.minorUnits <= 0) {
    errors.push({ field, message: "Amount must be greater than zero" });
  }
  validateCurrency(`${field}.currency`, amount.currency, errors);
}

export function validateSafeResult(field: string, value: number, errors: ValidationErrorDetail[]): void {
  if (!Number.isSafeInteger(value)) {
    errors.push({ field, message: "Result exceeds the safe integer range (INV-MON-01)" });
  }
}

export class ValidationError extends Error {
  readonly details: ValidationErrorDetail[];

  constructor(details: ValidationErrorDetail[]) {
    super(
      `Validation failed: ${details.map((d) => `${d.field}: ${d.message}`).join("; ")}`
    );
    this.name = "ValidationError";
    this.details = details;
  }
}

/**
 * Refusals the UI explains with their own next step. The messages stay the domain text; the UI
 * matches on these constants, never on copied strings.
 */
export const REFUSAL = {
  categoryUsedByBudget: "Archive active budgets for this category first",
  categoryHasChildren: "Archive active child categories first",
  categoryUsedByRecurringItem: "This category is used by a recurring item and cannot be archived",
  categoryUsedByPlannedExpense: "This category is used by a pending planned expense and cannot be archived",
  recurringAlreadyRealisedToday: "This recurring item was already realised today",
  plannedExpenseNotPending: {
    update: "Only pending planned expenses can be updated",
    cancel: "Only pending planned expenses can be cancelled",
    complete: "Only pending planned expenses can be completed",
  },
} as const;
