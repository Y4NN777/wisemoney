import { useTranslation } from "react-i18next";
import { operationAmountForAccount, operationEffect } from "@/analytics/operations.ts";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { formatMoney } from "@/money/money.ts";
import { operationIcon, operationTitle } from "./describe.ts";
import IconTile from "@/components/IconTile.tsx";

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
  /** Its name, where the page can say it better than the movement alone. */
  title?: string;
  /** The quiet line under the title. */
  detail: string;
  /** Laid straight on the page, larger, instead of inside a card. */
  open?: boolean;
  onOpen: () => void;
};

/** One movement, the same everywhere: its drawing, its name, its amount. Tapping it opens it. */
export default function MovementRow({ operation, snapshot, accountId = null, title, detail, open = false, onOpen }: MovementRowProps) {
  const { t } = useTranslation();
  const Icon = operationIcon(operation, snapshot);
  return (
    <li className={open ? "" : "border-b border-border last:border-b-0"}>
      <button type="button" onClick={onOpen} className={`flex w-full items-center text-left transition-colors hover:bg-accent/60 ${open ? "min-h-18 gap-4 rounded-md py-2" : "min-h-16 gap-3 px-4 py-2"}`}>
        <IconTile icon={Icon} large={open} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate ${open ? "text-[1.0625rem] font-semibold" : "font-medium"}`}>{title ?? operationTitle(operation, snapshot, t)}</span>
          <span className="block truncate text-sm text-muted-foreground">{detail}</span>
        </span>
        <MovementAmount operation={operation} accountId={accountId} className="max-w-[45%] shrink-0 break-words text-right text-[0.9375rem]" />
      </button>
    </li>
  );
}
