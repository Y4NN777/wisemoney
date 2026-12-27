import type { MasterKey } from "@/crypto/envelope.ts";
import { appendEvent } from "@/domain/eventStore.ts";
import { getSnapshot } from "@/domain/financialState.ts";
import { REFUSAL, ValidationError, type ValidationErrorDetail, nowMs, uuid } from "./validation.ts";

export type CreateCategoryParams = {
  name: string;
  parentId?: string;
  isSystemDefault?: boolean;
  masterKey: MasterKey;
};

export async function createCategory(
  params: CreateCategoryParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);

  if (!params.name || params.name.trim().length === 0) {
    errors.push({ field: "name", message: "Category name is required" });
  }
  if (params.parentId != null) {
    const parent = snapshot.categories.find((c) => c.id === params.parentId && c.isArchived !== true);
    if (parent == null) {
      errors.push({ field: "parentId", message: "Parent category not found" });
    }
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "category_created",
    entityId: id,
    payload: {
      name: params.name.trim(),
      parentId: params.parentId ?? null,
      isSystemDefault: params.isSystemDefault ?? false,
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });

  return id;
}

export type RenameCategoryParams = {
  categoryId: string;
  newName: string;
  masterKey: MasterKey;
};

export async function renameCategory(
  params: RenameCategoryParams
): Promise<void> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);
  if (!params.categoryId || snapshot.categories.find((c) => c.id === params.categoryId && c.isArchived !== true) == null) {
    errors.push({ field: "categoryId", message: "Category not found (INV-EVT-03)" });
  }
  if (!params.newName || params.newName.trim().length === 0) {
    errors.push({ field: "newName", message: "New name is required" });
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "category_renamed",
    entityId: params.categoryId,
    payload: {
      categoryId: params.categoryId,
      newName: params.newName.trim(),
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });
}

export type ArchiveCategoryParams = {
  categoryId: string;
  masterKey: MasterKey;
};

export async function archiveCategory(params: ArchiveCategoryParams): Promise<void> {
  const snapshot = await getSnapshot(params.masterKey);

  if (!params.categoryId || params.categoryId.trim().length === 0) {
    throw new ValidationError([{ field: "categoryId", message: "Category id is required" }]);
  }
  if (snapshot.categories.find((c) => c.id === params.categoryId && c.isArchived !== true) == null) {
    throw new ValidationError([{ field: "categoryId", message: "Category not found (INV-EVT-03)" }]);
  }
  if (snapshot.budgets.some((budget) => budget.categoryId === params.categoryId && !budget.isArchived)) {
    throw new ValidationError([{
      field: "categoryId",
      message: REFUSAL.categoryUsedByBudget,
    }]);
  }
  if (snapshot.categories.some((category) => category.parentId === params.categoryId && !category.isArchived)) {
    throw new ValidationError([{
      field: "categoryId",
      message: REFUSAL.categoryHasChildren,
    }]);
  }
  if (snapshot.recurringItems.some((item) => item.categoryId === params.categoryId && !item.isArchived)) {
    throw new ValidationError([{
      field: "categoryId",
      message: REFUSAL.categoryUsedByRecurringItem,
    }]);
  }
  if (snapshot.plannedExpenses.some(
    (item) => item.categoryId === params.categoryId && item.status === "pending",
  )) {
    throw new ValidationError([{
      field: "categoryId",
      message: REFUSAL.categoryUsedByPlannedExpense,
    }]);
  }

  await appendEvent({
    id: uuid(),
    timestamp: nowMs(),
    type: "category_archived",
    entityId: params.categoryId,
    payload: { categoryId: params.categoryId },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });
}
