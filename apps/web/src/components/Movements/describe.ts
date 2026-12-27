import { ArrowRightLeft, PiggyBank, Repeat2, type LucideIcon } from "lucide-react";
import type { useTranslation } from "react-i18next";
import type { FinancialOperation } from "../../domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "../../domain/financialState.ts";
import { categoryIcon } from "../../lib/categoryIcon.ts";
import { categoryDisplayName } from "../../lib/categoryName.ts";

type Translate = ReturnType<typeof useTranslation>["t"];

function categoryOf(operation: FinancialOperation, snapshot: FinancialStateSnapshot) {
  return snapshot.categories.find((item) => item.id === operation.categoryId);
}

/** What a movement is called: who or what it was for, else its category. */
export function operationTitle(operation: FinancialOperation, snapshot: FinancialStateSnapshot, t: Translate): string {
  if (operation.kind === "transfer") {
    if (operation.isLegacyExternal) return operation.externalDestination ?? t("operations.uncategorized");
    const from = snapshot.accounts.find((account) => account.id === operation.accountId)?.name ?? t("dashboard.unknownAccount");
    const to = snapshot.accounts.find((account) => account.id === operation.toAccountId)?.name ?? operation.externalDestination ?? t("dashboard.externalAccount");
    return `${from} → ${to}`;
  }
  if (operation.kind === "goal_contribution") return snapshot.goals.find((goal) => goal.id === operation.goalId)?.name ?? t("common.unknown");
  if (operation.merchant != null) return operation.merchant;
  if (operation.note.trim() !== "") return operation.note;
  const category = categoryOf(operation, snapshot);
  return category == null ? t(`operations.kinds.${operation.kind}`) : categoryDisplayName(category, t);
}

/** Its category, or its kind when it has none. */
export function operationNature(operation: FinancialOperation, snapshot: FinancialStateSnapshot, t: Translate): string {
  const category = categoryOf(operation, snapshot);
  return category == null ? t(`operations.kinds.${operation.isLegacyExternal ? "expense" : operation.kind}`) : categoryDisplayName(category, t);
}

export function operationContext(operation: FinancialOperation, snapshot: FinancialStateSnapshot, t: Translate): string {
  const values: string[] = [t(`operations.kinds.${operation.isLegacyExternal ? "expense" : operation.kind}`)];
  const account = snapshot.accounts.find((item) => item.id === operation.accountId)?.name;
  const category = categoryOf(operation, snapshot);
  if (account != null) values.push(account);
  if (category != null) values.push(categoryDisplayName(category, t));
  return values.join(" · ");
}

export function operationIcon(operation: FinancialOperation, snapshot: FinancialStateSnapshot): LucideIcon {
  if (operation.kind === "transfer") return ArrowRightLeft;
  if (operation.kind === "goal_contribution") return PiggyBank;
  if (operation.kind === "recurring_realisation" && operation.categoryId == null) return Repeat2;
  return categoryIcon(categoryOf(operation, snapshot));
}
