import { useTranslation } from "react-i18next";
import { operationAmountForAccount, operationEffect } from "../../analytics/operations.ts";
import type { FinancialOperation } from "../../domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "../../domain/financialState.ts";
import { formatMoney } from "../../types/money.ts";
import { operationIcon, operationTitle } from "./describe.ts";

export function MovementAmount({ operation, accountId, className = "" }: { operation: FinancialOperation; accountId: string | null; className?: string }) {
  const amount = operationAmountForAccount(operation, accountId);
  if (amount == null) return null;
  const effect = operationEffect(operation, accountId);
  const sign = effect === "incoming" ? "+" : effect === "outgoing" ? "−" : "";
  return (
    <span className={`font-bold tabular-nums ${effect === "incoming" ? "text-positive" : "text-foreground"} ${className}`}>
      {sign}{formatMoney({ minorUnits: Math.abs(amount.minorUnits), currency: amount.currency })}
    </span>
  );
}

type MovementRowProps = {
  operation: FinancialOperation;
  snapshot: FinancialStateSnapshot;
  accountId?: string | null;
  /** The quiet line under the title. */
  detail: string;
  onOpen: () => void;
};

/** One movement, the same on Home and in Activity: its drawing, its name, its amount. Tapping it opens it. */
export default function MovementRow({ operation, snapshot, accountId = null, detail, onOpen }: MovementRowProps) {
  const { t } = useTranslation();
  const Icon = operationIcon(operation, snapshot);
  return (
    <li className="border-b border-border last:border-b-0">
      <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-accent/60">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-attention-wash text-attention"><Icon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{operationTitle(operation, snapshot, t)}</span>
          <span className="block truncate text-sm text-muted-foreground">{detail}</span>
        </span>
        <MovementAmount operation={operation} accountId={accountId} className="max-w-[45%] shrink-0 break-words text-right text-[0.9375rem]" />
      </button>
    </li>
  );
}
