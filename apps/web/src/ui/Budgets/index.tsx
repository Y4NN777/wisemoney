import { useState, type FormEvent } from "react";
import { useFinancialState, useCreateBudget, useArchiveBudget } from "../../hooks/useFinancialState.ts";
import { Card, CardContent } from "../../components/ui/card.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import { Select, SelectContent, SelectEmptyState, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select.tsx";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "../../components/ui/dialog.tsx";
import ProgressItem from "../../components/ProgressItem.tsx";
import { Skeleton } from "../../components/ui/skeleton.tsx";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { currencyInputStep, formatMoney as formatMoneyValue, parseMajorUnits, currencyLabel } from "../../types/money.ts";
import { useTranslation } from "react-i18next";
import { orderCategoriesForDirection } from "../../domain/captureOrdering.ts";
import { categoryDisplayName } from "../../lib/categoryName.ts";
import { categoryIcon } from "../../lib/categoryIcon.ts";
import { actionFailureMessage } from "../../lib/actionFailure.ts";

function formatMoney(minorUnits: number, currency: string): string {
  return formatMoneyValue({ minorUnits, currency });
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, "0")}`;
}

/** "2026-12" as a person reads it: « décembre 2026 ». */
function monthName(period: string, language: string): string {
  const [year, month] = period.split("-").map(Number);
  return new Date(year!, month! - 1, 1).toLocaleDateString(language, { month: "long", year: "numeric" });
}

export default function Budgets() {
  const { t, i18n } = useTranslation();
  const { data: snapshot, isLoading } = useFinancialState();
  const createBudget = useCreateBudget();
  const archiveBudget = useArchiveBudget();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [budgetName, setBudgetName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [limitStr, setLimitStr] = useState("");
  const [periodMonth, setPeriodMonth] = useState(currentMonth());
  const [createError, setCreateError] = useState<string | null>(null);

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!budgetName.trim()) {
      setCreateError(t("budgets.errors.nameRequired"));
      return;
    }
    const currency = snapshot?.baseCurrency ?? "XOF";
    const minorUnits = parseMajorUnits(limitStr, currency);
    if (minorUnits == null || minorUnits <= 0) {
      setCreateError(t("budgets.errors.validAmount"));
      return;
    }
    if (!categoryId) {
      setCreateError(t("budgets.errors.selectCategory"));
      return;
    }
    const name = budgetName.trim();
    const category = snapshot?.categories.find((candidate) => candidate.id === categoryId);
    createBudget.mutate(
      {
        name,
        categoryId,
        limit: { minorUnits, currency },
        periodMonth,
      },
      {
        onSuccess: () => {
          setDialogOpen(false);
          setBudgetName("");
          setCategoryId("");
          setLimitStr("");
          setCreateError(null);
          toast.success(t("budgets.created"), {
            description: t("budgets.createdBody", {
              name,
              amount: formatMoney(minorUnits, currency),
              category: category == null ? t("budgets.unknown") : categoryDisplayName(category, t),
            }),
          });
        },
        onError: (failure) => {
          const message = actionFailureMessage(t, failure, "budgets.errors.failed");
          setCreateError(message);
          toast.error(message);
        },
      }
    );
  };

  if (isLoading) {
    return (
      <main aria-label={t("budgets.title")} className="app-page">
        <h1 className="page-title">{t("budgets.title")}</h1>
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </main>
    );
  }

  const allCategories = snapshot?.categories ?? [];
  const categories = orderCategoriesForDirection(allCategories, "expense");
  const activeBudgets = snapshot?.budgets.filter((b) => !b.isArchived) ?? [];
  const archivedBudgets = snapshot?.budgets.filter((b) => b.isArchived) ?? [];

  return (
    <main aria-label={t("budgets.title")} className="app-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("budgets.title")}</h1>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 mr-1" />
              {t("budgets.add")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("budgets.create")}</DialogTitle>
              <DialogDescription>{t("budgets.createHelp")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              {createError != null && (
                <p role="alert" className="text-destructive text-sm">{createError}</p>
              )}
              <div className="space-y-2">
                <Label htmlFor="budget-name">{t("budgets.name")}</Label>
                <Input
                  id="budget-name"
                  placeholder={t("budgets.namePlaceholder")}
                  value={budgetName}
                  onChange={(e) => setBudgetName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="budget-category">{t("budgets.category")}</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger id="budget-category">
                    <SelectValue placeholder={t("budgets.categoryPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.length === 0 ? (
                      <SelectEmptyState>{t("common.noCategories")}</SelectEmptyState>
                    ) : (
                      categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{categoryDisplayName(c, t)}</SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <p className="text-xs leading-relaxed text-muted-foreground">{t("budgets.categoryHelp")}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="budget-limit">{t("budgets.monthlyLimit", { currency: currencyLabel(snapshot?.baseCurrency ?? "XOF") })}</Label>
                <Input
                  id="budget-limit"
                  type="number"
                  step={currencyInputStep(snapshot?.baseCurrency ?? "XOF")}
                  min={currencyInputStep(snapshot?.baseCurrency ?? "XOF")}
                  value={limitStr}
                  onChange={(e) => setLimitStr(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="budget-period">{t("budgets.period")}</Label>
                <Input
                  id="budget-period"
                  type="month"
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" disabled={createBudget.isPending} className="w-full">
                {createBudget.isPending ? t("budgets.creating") : t("budgets.create")}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {activeBudgets.length === 0 && archivedBudgets.length === 0 && (
        <div className="empty-state">
          <p className="font-semibold text-foreground">{t("budgets.empty")}</p>
          <p className="mt-1">{t("budgets.howItWorksBody")}</p>
        </div>
      )}

      {activeBudgets.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
          <h2 className="sr-only">{t("budgets.active")}</h2>
          {activeBudgets.map((budget) => {
            const prog = snapshot?.budgetProgress[budget.id];
            const cat = allCategories.find((c) => c.id === budget.categoryId);
            const overspent = prog != null && prog.percentage > 100;
            const nearing = prog != null && prog.percentage >= 80 && !overspent;
            const difference = prog == null ? 0 : prog.limit.minorUnits - prog.spent.minorUnits;

            const category = cat == null ? t("budgets.unknown") : categoryDisplayName(cat, t);

            return (
              <ProgressItem
                key={budget.id}
                icon={categoryIcon(cat)}
                title={budget.name}
                detail={[...(category === budget.name ? [] : [category]), monthName(budget.periodMonth, i18n.language)].join(" · ")}
                headline={prog == null ? undefined : t(overspent ? "budgets.overBy" : "budgets.remaining", { amount: formatMoney(Math.abs(difference), prog.limit.currency) })}
                measure={prog == null ? undefined : t("budgets.spentOf", { spent: formatMoney(prog.spent.minorUnits, prog.spent.currency), limit: formatMoney(prog.limit.minorUnits, prog.limit.currency) })}
                percentage={prog?.percentage}
                tone={overspent ? "over" : nearing ? "near" : "calm"}
                archiveLabel={t("budgets.archiveAria", { name: budget.name })}
                archiving={archiveBudget.isPending}
                onArchive={() => archiveBudget.mutate(
                  { budgetId: budget.id },
                  {
                    onSuccess: () => toast.success(t("budgets.archivedSuccess"), { description: t("budgets.archivedBody", { name: budget.name }) }),
                    onError: (failure) => toast.error(actionFailureMessage(t, failure, "budgets.errors.archiveFailed")),
                  },
                )}
              />
            );
          })}
        </div>
      )}

      {archivedBudgets.length > 0 && (
        <details className="group">
          <summary className="text-sm text-muted-foreground cursor-pointer py-2 hover:text-foreground">
            {t("budgets.archived")} ({archivedBudgets.length})
          </summary>
          <div className="space-y-2 mt-2">
            {archivedBudgets.map((budget) => {
              const cat = allCategories.find((c) => c.id === budget.categoryId);
              return (
                <Card key={budget.id} className="opacity-60">
                  <CardContent className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm block truncate">{budget.name}</span>
                      <span className="block text-sm text-muted-foreground">{cat == null ? t("budgets.unknown") : categoryDisplayName(cat, t)}</span>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">{monthName(budget.periodMonth, i18n.language)}</span>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </details>
      )}
    </main>
  );
}
