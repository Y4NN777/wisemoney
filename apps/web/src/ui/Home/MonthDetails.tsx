import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, BarChart3, Info, Lightbulb, Repeat, Target, TrendingUp, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { selectAccountDistribution, selectBalanceTimeline, selectCashFlowTimeline, selectExpensesByCategory, selectUpcomingCommitments, UNCATEGORIZED_CATEGORY_ID, type DateRange } from "@/analytics/dashboard.ts";
import { monthRange, stepMonth, type Month } from "@/analytics/dateRanges.ts";
import { summarizeMonthlyActivity } from "@/analytics/operations.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Progress } from "@/components/ui/progress.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import AppFaultPanel from "@/errors/AppFaultPanel.tsx";
import { classifyAppError } from "@/errors/diagnostics.ts";
import { useHistoricalState } from "@/hooks/useFinancialState.ts";
import { getAICapability, type AICapability } from "@/lib/capabilities.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";
import { requestInsight, type AIResult } from "@/pillars/intelligence/index.ts";
import { useMasterKey } from "@/vault/masterKeyContext.ts";
import { InsightCard } from "./AiInsightCard.tsx";
import AttentionCard from "./AttentionCard.tsx";
import { formatDate, formatMoney } from "./format.ts";
import { BalanceTrendChart, CashFlowTrendChart, SpendingBar } from "./HomeCharts.tsx";
import { HealthRail } from "./HomePlanningCards.tsx";
import { MonthActivity } from "./HomeSummary.tsx";
import { comparePeriodAmounts } from "./periodComparison.ts";

type MonthDetailsProps = {
  snapshot: FinancialStateSnapshot;
  operations: readonly FinancialOperation[];
  range: DateRange;
  previousRange: DateRange;
  attentionRevision: number;
  onAttentionChange: () => void;
};

/** The state as the month ended, replayed from the journal the moment someone opens its details. */
export function PastMonthDetails({ month, ...details }: Omit<MonthDetailsProps, "snapshot" | "previousRange"> & { month: Month }) {
  const query = useHistoricalState(month.year, month.month);
  if (query.error != null) return <AppFaultPanel faultCode={classifyAppError(query.error, "dashboard_load")} surfaceId="dashboard" onRetry={() => { void query.refetch(); }} />;
  if (query.data == null) return <Skeleton className="h-40 w-full" />;
  return <MonthDetails {...details} snapshot={query.data} previousRange={monthRange(stepMonth(month, -1), query.data.periodEnd)} />;
}

/** Everything else the month can tell: money in and out, alerts, charts, plans, the AI reading. */
export default function MonthDetails({ snapshot, operations, range, previousRange, attentionRevision, onAttentionChange }: MonthDetailsProps) {
  const { t } = useTranslation();
  const masterKey = useMasterKey();
  const [aiInsight, setAiInsight] = useState<AIResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiCapability, setAiCapability] = useState<AICapability | null>(null);
  const { start: periodStart, end: periodEnd } = range;
  const currency = snapshot.baseCurrency;

  useEffect(() => {
    let active = true;
    void getAICapability()
      .then((capability) => { if (active) setAiCapability(capability); })
      .catch(() => { if (active) setAiCapability(null); });
    return () => { active = false; };
  }, [masterKey]);

  const categories = snapshot.categories;
  const activeBudgets = snapshot.budgets.filter((budget) => !budget.isArchived);
  const activeGoals = snapshot.goals.filter((goal) => !goal.isArchived);
  const accountDistribution = useMemo(() => selectAccountDistribution(snapshot), [snapshot]);
  const upcomingCommitments = useMemo(() => selectUpcomingCommitments(snapshot), [snapshot]);
  const summary = useMemo(() => summarizeMonthlyActivity({ operations, ...range, accountId: null, displayCurrency: currency }), [currency, operations, range]);
  const previous = useMemo(() => summarizeMonthlyActivity({ operations, ...previousRange, accountId: null, displayCurrency: currency }), [currency, operations, previousRange]);
  const overview = useMemo((): FinancialStateSnapshot => ({
    ...snapshot,
    periodIncome: summary.received,
    periodExpenses: summary.spent,
    netCashFlow: summary.difference,
  }), [snapshot, summary]);
  const categorySpending = useMemo(() => {
    const items = selectExpensesByCategory(operations, range, currency).map((item) => {
      const category = categories.find((candidate) => candidate.id === item.categoryId);
      return { ...item, name: item.categoryId === UNCATEGORIZED_CATEGORY_ID ? t("operations.uncategorized") : category == null ? t("common.unknown") : categoryDisplayName(category, t) };
    });
    return { items, total: items.reduce((sum, item) => sum + item.amount.minorUnits, 0) };
  }, [categories, currency, operations, range, t]);
  const cashFlowSeries = useMemo(() => selectCashFlowTimeline(operations, range, 8), [operations, range]);
  const balanceSeries = useMemo(() => selectBalanceTimeline(snapshot.totalBalance, operations, range, 10), [operations, range, snapshot.totalBalance]);

  const handleAiInsight = async () => {
    if (aiLoading || aiCapability?.available !== true) return;
    setAiLoading(true);
    try {
      setAiInsight(await requestInsight("insight", overview, masterKey));
    } catch {
      setAiInsight({ unavailable: true, taskType: "reasoning", message: t("dashboard.insightLoadFailed") });
    } finally {
      setAiLoading(false);
    }
  };
  const asOfDayStart = new Date(snapshot.asOfTimestamp).setHours(0, 0, 0, 0);

  return (
    <>
      <MonthActivity
        snapshot={overview}
        comparison={{
          incomeChange: comparePeriodAmounts(summary.received.minorUnits, previous.received.minorUnits),
          expenseChange: comparePeriodAmounts(summary.spent.minorUnits, previous.spent.minorUnits),
        }}
        range={range}
      />
      <AttentionCard snapshot={snapshot} revision={attentionRevision} onChange={onAttentionChange} />
    <section aria-label={t("dashboard.analyticsOverview")} className="space-y-3">
      <Card className="interactive-surface metric-surface">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">{t("dashboard.balanceTrend")}</CardTitle>
          <Button asChild variant="ghost" size="sm"><Link to="/operations" search={range}>{t("dashboard.viewAll")}</Link></Button>
        </CardHeader>
        <CardContent>
          <BalanceTrendChart points={balanceSeries} currency={currency} periodStart={periodStart} />
        </CardContent>
      </Card>
      <Card className="interactive-surface metric-surface">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">{t("dashboard.cashFlowTrend")}</CardTitle>
          <TrendingUp className="h-4 w-4 text-ocean-primary" />
        </CardHeader>
        <CardContent>
          <CashFlowTrendChart points={cashFlowSeries} currency={currency} />
        </CardContent>
      </Card>

      <Card className="interactive-surface">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">{t("dashboard.spendingMix")}</CardTitle>
          <BarChart3 className="h-4 w-4 text-ocean-primary" />
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {categorySpending.items.length > 0 ? (
              categorySpending.items.slice(0, 6).map((category) => (
                <SpendingBar
                  key={category.categoryId}
                  label={category.name}
                  amount={category.amount.minorUnits}
                  total={categorySpending.total}
                  currency={category.amount.currency}
                  categoryId={category.categoryId}
                 
                  start={periodStart}
                  end={periodEnd}
                />
              ))
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">{t("dashboard.categoryNone")}</p>
            )}
          </div>
        </CardContent>
      </Card>
    </section>
          <HealthRail
            activeBudgets={activeBudgets}
            activeGoals={activeGoals}
            snapshot={snapshot}
          />

          <section className="grid gap-3 sm:grid-cols-2">
            {upcomingCommitments.length > 0 && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <CardTitle className="text-base">{t("dashboard.upcoming")}</CardTitle>
                  <Repeat className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {upcomingCommitments.slice(0, 5).map((item) => (
                      <li key={item.id} className="border-b border-border py-2 last:border-b-0">
                        <Link
                          to={item.kind === "planned_expense" ? "/planned-expenses" : item.kind === "recurring_expense" ? "/recurring" : "/debts"}
                          className="interactive-surface flex items-center justify-between gap-3"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{item.label}</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {t(`dashboard.commitmentKinds.${item.kind}`)}
                              {item.dueAt == null
                                ? ""
                                : ` · ${item.dueAt < asOfDayStart ? t("dashboard.overdueDate", { date: formatDate(item.dueAt) }) : formatDate(item.dueAt)}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(item.amount.minorUnits, item.amount.currency)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {accountDistribution.length > 1 && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <CardTitle className="text-base">{t("dashboard.accountDistribution")}</CardTitle>
                  <Wallet className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent className="space-y-3">
                  {accountDistribution.slice(0, 6).map((account) => (
                    <div key={account.accountId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium">{account.name}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{formatMoney(account.amount.minorUnits, account.amount.currency)}</span>
                      </div>
                      {account.share == null ? (
                        <p className="text-xs text-muted-foreground">{t("dashboard.accountShareUnavailable")}</p>
                      ) : (
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-ocean-primary" style={{ width: `${Math.min(100, account.share)}%` }} /></div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {activeBudgets.length > 0 && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <CardTitle className="text-base">{t("budgets.title")}</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent className="space-y-4">
                  {activeBudgets.map((budget) => {
                    const prog = snapshot.budgetProgress[budget.id];
                    if (prog == null) return null;
                    const cat = snapshot.categories.find((c) => c.id === budget.categoryId);
                    const overspent = prog.percentage > 100;
                    const limitReached = prog.percentage === 100;
                    const nearingLimit = prog.percentage >= 70 && !limitReached && !overspent;
                    const budgetStatus = overspent
                      ? t("dashboard.budgetStates.exceeded")
                      : limitReached
                        ? t("dashboard.budgetStates.reached")
                        : nearingLimit
                          ? t("dashboard.budgetStates.watch")
                          : t("dashboard.budgetStates.within");
                    return (
                      <div key={budget.id} className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
                          <span className="flex items-center gap-1 min-w-0">
                            <span className="truncate">{budget.name}</span>
                            <Badge variant="outline" className="text-xs px-1.5 py-0 h-4 font-normal shrink-0">
                              {cat == null ? t("common.unknown") : categoryDisplayName(cat, t)}
                            </Badge>
                            {(nearingLimit || limitReached) && <Info className="h-3 w-3 text-attention shrink-0" />}
                            {overspent && <AlertTriangle className="h-3 w-3 text-negative shrink-0" />}
                          </span>
                          <span className={overspent ? "text-negative font-medium" : nearingLimit ? "text-attention font-medium" : "text-muted-foreground"}>
                            {formatMoney(prog.spent.minorUnits, prog.spent.currency)} / {formatMoney(prog.limit.minorUnits, prog.limit.currency)}
                          </span>
                        </div>
                        <Progress
                          value={Math.min(prog.percentage, 100)}
                          className={overspent ? "bg-negative-wash [&>div]:bg-negative" : nearingLimit || limitReached ? "bg-attention-wash [&>div]:bg-attention" : ""}
                        />
                        <p className={`text-xs ${overspent ? "text-negative" : nearingLimit || limitReached ? "text-attention" : "text-muted-foreground"}`}>
                          {budgetStatus}{nearingLimit ? ` · ${t("dashboard.remaining", { percentage: Math.round(100 - prog.percentage) })}` : ""}
                        </p>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </section>

          {activeGoals.length > 0 && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">{t("goals.title")}</CardTitle>
                <Target className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {activeGoals.map((goal) => {
                  const prog = snapshot.goalProgress[goal.id];
                  if (prog == null) return null;
                  return (
                    <div key={goal.id} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span>{goal.name}</span>
                        <span className="text-muted-foreground">
                          {formatMoney(prog.accumulated.minorUnits, prog.accumulated.currency)} / {formatMoney(prog.target.minorUnits, prog.target.currency)}
                        </span>
                      </div>
                      <Progress value={Math.min(prog.percentage, 100)} />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
          {(aiInsight != null || aiCapability?.available === true) && (
            <section aria-label={t("dashboard.aiInsight")} className="max-w-xl">
              {aiInsight != null ? (
                <InsightCard insight={aiInsight} />
              ) : (
                <Card>
                  <CardHeader className="flex flex-row items-center gap-2 pb-2">
                    <Lightbulb className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-sm font-medium">{t("dashboard.aiInsight")}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { void handleAiInsight(); }}
                      disabled={aiLoading}
                    >
                      {aiLoading ? t("dashboard.analyzing") : t("dashboard.analyzePeriod")}
                    </Button>
                  </CardContent>
                </Card>
              )}
            </section>
          )}
    </>
  );
}
