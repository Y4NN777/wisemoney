import { ArrowRightLeft, PiggyBank, Repeat2, type LucideIcon } from "lucide-react";
import type { useTranslation } from "react-i18next";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { categoryIcon } from "@/lib/categoryIcon.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";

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

/** The same, seen from one account: a transfer only needs to name the other one. */
export function operationTitleIn(accountId: string, operation: FinancialOperation, snapshot: FinancialStateSnapshot, t: Translate): string {
  if (operation.kind !== "transfer" || operation.isLegacyExternal) return operationTitle(operation, snapshot, t);
  const arriving = operation.toAccountId === accountId;
  const otherId = arriving ? operation.accountId : operation.toAccountId;
  const other = snapshot.accounts.find((account) => account.id === otherId)?.name ?? operation.externalDestination ?? t("dashboard.externalAccount");
  return t(arriving ? "account.from" : "account.to", { account: other });
}

/** « Aujourd'hui », « Hier », else the date. */
export function operationDay(timestamp: number, now: number, locale: string, t: Translate): string {
  const dayStart = (value: number) => new Date(value).setHours(0, 0, 0, 0);
  if (dayStart(timestamp) === dayStart(now)) return t("dashboard.today");
  if (dayStart(timestamp) === new Date(now).setHours(-24, 0, 0, 0)) return t("dashboard.yesterday");
  return new Date(timestamp).toLocaleDateString(locale, { month: "short", day: "numeric" });
}

/** The quiet line under a movement: its day, and why for a transfer, whose title is taken by the accounts. */
export function operationWhen(operation: FinancialOperation, now: number, locale: string, t: Translate): string {
  const day = operationDay(operation.timestamp, now, locale, t);
  return operation.kind === "transfer" && operation.note.trim() !== "" ? `${day} · ${operation.note}` : day;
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
