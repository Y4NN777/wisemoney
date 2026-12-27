import type { MasterKey } from "@/crypto/envelope.ts";
import { appendEvent } from "@/domain/eventStore.ts";
import type { MoneyDTO } from "@/domain/financialState.ts";
import { getSnapshot } from "@/domain/financialState.ts";
import { ValidationError, type ValidationErrorDetail, nowMs, uuid, validateMoney, validateSafeResult } from "./validation.ts";

export type CreateGoalParams = {
  name: string;
  targetAmount: MoneyDTO;
  targetDate?: number;
  masterKey: MasterKey;
};

export async function createGoal(
  params: CreateGoalParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  if (!params.name || params.name.trim().length === 0) {
    errors.push({ field: "name", message: "Goal name is required" });
  }
  validateMoney("targetAmount", params.targetAmount, errors, { positive: true });
  if (params.targetDate != null && !Number.isSafeInteger(params.targetDate)) {
    errors.push({ field: "targetDate", message: "Must be a Unix timestamp in milliseconds" });
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "goal_created",
    entityId: id,
    payload: {
      name: params.name.trim(),
      targetAmount: params.targetAmount,
      targetDate: params.targetDate ?? null,
    },
    masterKey: params.masterKey,
  });

  return id;
}

export type RecordGoalContributionParams = {
  goalId: string;
  amount: MoneyDTO;
  masterKey: MasterKey;
};

export async function recordGoalContribution(
  params: RecordGoalContributionParams
): Promise<string> {
  const errors: ValidationErrorDetail[] = [];
  const snapshot = await getSnapshot(params.masterKey);

  const goal = snapshot.goals.find((g) => g.id === params.goalId && !g.isArchived);
  if (!goal) {
    errors.push({ field: "goalId", message: "Goal not found (INV-EVT-03)" });
  }
  validateMoney("amount", params.amount, errors, { positive: true });
  if (goal != null && params.amount.currency !== goal.targetAmount.currency) {
    errors.push({ field: "amount.currency", message: "Must match goal currency" });
  }
  if (goal != null && Number.isSafeInteger(params.amount.minorUnits)) {
    validateSafeResult("amount", goal.accumulated.minorUnits + params.amount.minorUnits, errors);
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "goal_contribution",
    entityId: params.goalId,
    payload: {
      goalId: params.goalId,
      amount: params.amount,
    },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });

  return id;
}

export type ArchiveGoalParams = {
  goalId: string;
  masterKey: MasterKey;
};

export async function archiveGoal(
  params: ArchiveGoalParams
): Promise<void> {
  const snapshot = await getSnapshot(params.masterKey);
  const goal = snapshot.goals.find((g) => g.id === params.goalId);
  if (!params.goalId || params.goalId.trim().length === 0) {
    throw new ValidationError([{ field: "goalId", message: "Goal id is required" }]);
  }
  if (goal == null || goal.isArchived) {
    throw new ValidationError([{ field: "goalId", message: "Goal not found (INV-EVT-03)" }]);
  }

  const id = uuid();
  const now = nowMs();

  await appendEvent({
    id,
    timestamp: now,
    type: "goal_archived",
    entityId: params.goalId,
    payload: { goalId: params.goalId },
    masterKey: params.masterKey,
    expectedLastEventId: snapshot.asOfEventId,
  });
}
