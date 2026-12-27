import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import { useRecordGoalContribution } from "@/hooks/useFinancialState.ts";
import { amountPlaceholder, currencyLabel, parseMajorUnits } from "@/money/money.ts";
import { recordCoachFormFault } from "@/coach/index.ts";
import { useActiveAccounts } from "./captureContext.ts";

export function GoalForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const { snapshot } = useActiveAccounts();
  const recordGoalContribMutation = useRecordGoalContribution();
  const amountRef = useRef<HTMLInputElement | null>(null);
  const activeGoals = useMemo(() => snapshot?.goals.filter((goal) => !goal.isArchived) ?? [], [snapshot]);

  const [goalId, setGoalId] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // At once, before the dialog picks a field: a delay took the cursor from people already typing.
    amountRef.current?.focus({ preventScroll: true });
  }, []);

  const baseCurrency = snapshot?.baseCurrency ?? "";
  const goalCurrency = activeGoals.find((goal) => goal.id === goalId)?.targetAmount.currency ?? baseCurrency;
  const amount = parseMajorUnits(amountStr, goalCurrency);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (goalId === "") {
      recordCoachFormFault("capture.goal.selection", "objectifs");
      setError(t("capture.goal.errors.selectGoal"));
      return;
    }
    if (amount == null || amount <= 0) {
      recordCoachFormFault("capture.goal.amount", "objectifs");
      setError(t("capture.goal.errors.validAmount"));
      return;
    }
    try {
      await recordGoalContribMutation.mutateAsync({ goalId, amount: { minorUnits: amount, currency: goalCurrency } });
      toast.success(t("capture.goal.recorded"));
      setAmountStr("");
      onDone();
    } catch {
      recordCoachFormFault("capture.goal.save", "objectifs");
      const message = t("capture.goal.errors.failed");
      setError(message);
      toast.error(message);
    }
  };

  return (
    <form onSubmit={(event) => { void handleSubmit(event); }} className="space-y-4">
      {activeGoals.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("captureSheet.goalsEmpty")}</p>
          <Button asChild type="button" variant="outline" className="w-full">
            <Link to="/planning">{t("captureSheet.openPlanning")}</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="capture-sheet-goal">{t("capture.tabs.goal")}</Label>
            <Select value={goalId} onValueChange={setGoalId}>
              <SelectTrigger id="capture-sheet-goal"><SelectValue placeholder={t("capture.goal.selectGoal")} /></SelectTrigger>
              <SelectContent>
                {activeGoals.map((goal) => (
                  <SelectItem key={goal.id} value={goal.id}>{goal.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="capture-sheet-goal-amount">{t("capture.goal.amount")}</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{currencyLabel(goalCurrency)}</span>
              <Input
                id="capture-sheet-goal-amount"
                ref={amountRef}
                type="text"
                inputMode="decimal"
                placeholder={amountPlaceholder(goalCurrency)}
                value={amountStr}
                onChange={(event) => setAmountStr(event.target.value)}
                className="h-14 pl-18 text-xl tabular-nums"
                required
              />
            </div>
          </div>
          {error != null && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={recordGoalContribMutation.isPending} className="min-h-12 w-full">
            {recordGoalContribMutation.isPending ? t("capture.goal.submitting") : t("capture.goal.submit")}
          </Button>
        </>
      )}
    </form>
  );
}
