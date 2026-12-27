import type { MasterKey } from "@/crypto/envelope.ts";
import { appendEvent } from "@/domain/eventStore.ts";
import type { MoneyDTO } from "@/domain/financialState.ts";
import { getSnapshot } from "@/domain/financialState.ts";
import { ValidationError, type ValidationErrorDetail, nowMs, uuid, validateMoney } from "./validation.ts";

export type CreateBudgetParams = {
  name: string;
  categoryId: string;
  limit: MoneyDTO;
  periodMonth: string;
  masterKey: MasterKey;
};

export async function createBudget(
  params: CreateBudgetParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);

  if (!params.name || params.name.trim().length === 0) {
    errors.push({ field: "name", message: "Budget name is required" });
  }
  const category = snapshot.categories.find((c) => c.id === params.categoryId && c.isArchived !== true);
  if (!category) {
    errors.push({ field: "categoryId", message: "Category not found (INV-EVT-03)" });
  }
  validateMoney("limit", params.limit, errors, { positive: true });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(params.periodMonth)) {
    errors.push({ field: "periodMonth", message: "Must be YYYY-MM format" });
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "budget_created",
    entityId: params.categoryId,
    payload: {
      name: params.name.trim(),
      categoryId: params.categoryId,
      limit: params.limit,
      periodMonth: params.periodMonth,
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });

  return id;
}

export type ArchiveBudgetParams = {
  budgetId: string;
  masterKey: MasterKey;
};

export async function archiveBudget(
  params: ArchiveBudgetParams
): Promise<void> {
  const snapshot = await getSnapshot(params.masterKey);
  const budget = snapshot.budgets.find((b) => b.id === params.budgetId);
  if (!params.budgetId || params.budgetId.trim().length === 0) {
    throw new ValidationError([{ field: "budgetId", message: "Budget id is required" }]);
  }
  if (budget == null || budget.isArchived) {
    throw new ValidationError([{ field: "budgetId", message: "Budget not found (INV-EVT-03)" }]);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "budget_archived",
    entityId: params.budgetId,
    payload: { budgetId: params.budgetId },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });
}
