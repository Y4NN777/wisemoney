import { useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import BottomSheet from "../components/BottomSheet.tsx";
import { Button } from "../components/ui/button.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select.tsx";
import { orderCategoriesForDirection, recentCategoryIds } from "../domain/captureOrdering.ts";
import type { FinancialStateSnapshot } from "../domain/financialState.ts";
import { useCreateBudget, useTransactionsInRange } from "../hooks/useFinancialState.ts";
import { actionFailureMessage } from "../lib/actionFailure.ts";
import { categoryDisplayName } from "../lib/categoryName.ts";
import { currencyLabel, parseMajorUnits } from "../types/money.ts";

type BudgetSheetProps = {
  open: boolean;
  onClose: () => void;
  focusAfter: () => HTMLElement | null;
  snapshot: FinancialStateSnapshot;
};

/** A first budget in two answers: which kind of expense, and how much a month. */
export default function BudgetSheet({ open, onClose, focusAfter, snapshot }: BudgetSheetProps) {
  const { t } = useTranslation();
  const create = useCreateBudget();
  const until = useMemo(() => Date.now(), [snapshot]);
  const { data: transactions } = useTransactionsInRange(0, until);
  // What was just spent on comes first: that is the budget the user has in mind.
  const categories = useMemo(
    () => orderCategoriesForDirection(snapshot.categories, "expense", recentCategoryIds((transactions ?? []).filter(({ direction }) => direction === "expense"))),
    [snapshot.categories, transactions],
  );
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [limit, setLimit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const category = categories.find(({ id }) => id === chosenId) ?? categories[0];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (create.isPending || category == null) return;
    const currency = snapshot.baseCurrency;
    const minorUnits = parseMajorUnits(limit, currency);
    if (minorUnits == null || minorUnits <= 0) { setError(t("firstSession.amountInvalid")); return; }
    setError(null);
    const now = new Date();
    create.mutate({
      name: categoryDisplayName(category, t),
      categoryId: category.id,
      limit: { minorUnits, currency },
      periodMonth: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
    }, {
      onSuccess: onClose,
      onError: (failure) => setError(actionFailureMessage(t, failure, "budgets.errors.failed")),
    });
  };

  return (
    <BottomSheet open={open} title={t("firstSession.plan.title")} onClose={onClose} focusAfter={focusAfter}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="first-budget-category">{t("budgets.category")}</Label>
          <Select value={category?.id ?? ""} onValueChange={setChosenId}>
            <SelectTrigger id="first-budget-category" className="h-12 rounded-xl text-base"><SelectValue /></SelectTrigger>
            <SelectContent>{categories.map((item) => <SelectItem key={item.id} value={item.id}>{categoryDisplayName(item, t)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="first-budget-limit">{t("firstSession.plan.limit")}</Label>
          <div className="relative">
            <Input id="first-budget-limit" inputMode="decimal" autoComplete="off" placeholder="0" value={limit} onChange={(event) => setLimit(event.target.value)} className="h-12 rounded-xl pr-20 text-base tabular-nums" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">{currencyLabel(snapshot.baseCurrency)}</span>
          </div>
        </div>
        {error != null && <p role="alert" className="font-semibold text-destructive">{error}</p>}
        <Button type="submit" variant="relief" size="lg" className="mb-1 w-full" disabled={create.isPending}>{t("firstSession.save")}</Button>
      </form>
    </BottomSheet>
  );
}
