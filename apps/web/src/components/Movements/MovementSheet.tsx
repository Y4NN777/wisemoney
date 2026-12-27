import { useMemo, type ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { useTransactionsInRange } from "@/hooks/useFinancialState.ts";
import { TransactionEditDialogs, useTransactionEditing } from "./TransactionEditing.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet.tsx";
import { operationContext, operationTitle } from "./describe.ts";
import { MovementAmount } from "./MovementRow.tsx";

type MovementSheetProps = {
  operation: FinancialOperation | null;
  snapshot: FinancialStateSnapshot;
  accountId?: string | null;
  onClose: () => void;
};

/**
 * The detail of a movement. An income or expense can be corrected or deleted from it: an operation's
 * id is its transaction event id, so the editable record is looked up by that id. Transfers and goal
 * contributions have no such record and stay read-only.
 */
export default function MovementSheet({ operation, snapshot, accountId = null, onClose }: MovementSheetProps) {
  const { t, i18n } = useTranslation();
  const editing = useTransactionEditing();
  const transactions = useTransactionsInRange(0, snapshot.asOfTimestamp).data;
  const transaction = useMemo(() => operation == null ? undefined : transactions?.find((item) => item.id === operation.id), [operation, transactions]);

  return (
    <>
      <Sheet open={operation != null} onOpenChange={(open) => { if (!open) onClose(); }}>
        <SheetContent side="right" className="w-full max-w-md sm:max-w-md">
          {operation != null && (
            <>
              <SheetHeader>
                <SheetTitle>{operationTitle(operation, snapshot, t)}</SheetTitle>
                <SheetDescription>{t(`operations.kinds.${operation.kind}`)}</SheetDescription>
              </SheetHeader>
              <p className="mt-6"><MovementAmount operation={operation} accountId={accountId} className="text-3xl tracking-tight" /></p>
              <dl className="mt-4 divide-y divide-border border-y border-border">
                <Detail name={t("operations.date")}>{new Intl.DateTimeFormat(i18n.language, { dateStyle: "long", timeStyle: "short" }).format(operation.timestamp)}</Detail>
                <Detail name={t("operations.details")}>{operationContext(operation, snapshot, t)}</Detail>
                {operation.note.trim() !== "" && operation.note !== operationTitle(operation, snapshot, t) && <Detail name={t("operations.note")}>{operation.note}</Detail>}
              </dl>
              {transaction != null && (
                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  <Button type="button" variant="outline" onClick={() => { onClose(); editing.startEdit(transaction); }}>
                    <Pencil className="h-4 w-4" />{t("dashboard.transactionActions.edit")}
                  </Button>
                  <Button type="button" variant="outline" className="text-destructive" onClick={() => { onClose(); editing.startDelete(transaction); }}>
                    <Trash2 className="h-4 w-4" />{t("dashboard.transactionActions.delete")}
                  </Button>
                </div>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
      <TransactionEditDialogs editing={editing} categories={snapshot.categories} />
    </>
  );
}

function Detail({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
