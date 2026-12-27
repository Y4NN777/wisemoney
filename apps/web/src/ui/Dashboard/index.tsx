import { Fragment, useRef, useState, useMemo, useEffect, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useFinancialOperations, useFinancialState, useHasAnyMoneyMovement, useHistoricalState, useTransactionsInRange } from "../../hooks/useFinancialState.ts";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { Badge } from "../../components/ui/badge.tsx";
import { Progress } from "../../components/ui/progress.tsx";
import { Skeleton } from "../../components/ui/skeleton.tsx";
import { Button } from "../../components/ui/button.tsx";
import {
  AlertTriangle, ArrowUp, ArrowDown, Wallet, TrendingUp, Target, Repeat,
  Info, BarChart3,
  Lightbulb, ArrowRightLeft, CalendarDays,
} from "lucide-react";
import type { FinancialStateSnapshot } from "../../domain/financialState.ts";
import type { FinancialOperation } from "../../domain/financialOperations.ts";
import { useMasterKey } from "../../lib/masterKeyContext.ts";
import { getAICapability, type AICapability } from "../../lib/capabilities.ts";
import { requestInsight } from "../../pillars/intelligence/index.ts";
import type { AIResult } from "../../pillars/intelligence/index.ts";
import { useTranslation } from "react-i18next";
import { categoryDisplayName } from "../../lib/categoryName.ts";
import { getDashboardMode } from "./dashboardMode.ts";
import { useOpenCaptureSheet } from "../../components/CaptureSheet/index.tsx";
import DeviceUnlockOffer from "../../components/DeviceUnlockOffer/index.tsx";
import AssistantCard from "../../components/AssistantCard/index.tsx";
import LearnCard from "../../components/LearnCard/index.tsx";
import StartGuide from "../../firstSession/StartGuide.tsx";
import { useFirstSessionState, useUpdateFirstSession } from "../../firstSession/hooks.ts";
import { selectGuide, type Guide, type GuideStep } from "../../firstSession/firstSession.ts";
import { comparePeriodAmounts } from "./periodComparison.ts";
import { homeNudge } from "./homeNudge.ts";
import {
  selectAccountDistribution,
  selectAccountOperations,
  selectBalanceTimeline,
  selectCashFlowTimeline,
  selectExpensesByCategory,
  selectUpcomingCommitments,
  UNCATEGORIZED_CATEGORY_ID,
  } from "../../analytics/dashboard.ts";
import { summarizeMonthlyActivity } from "../../analytics/operations.ts";
import AppFaultPanel from "../../errors/AppFaultPanel.tsx";
import { classifyAppError } from "../../errors/diagnostics.ts";
import { formatMoney, formatDate, computePrevPeriod } from "./format.ts";
import { type HomeSectionId, indexTransactionsById, selectHomeLayout, selectRecentMovements, RECENT_MOVEMENT_LIMIT } from "./homeSelectors.ts";
import RecentMovements from "./RecentMovements.tsx";
import HomeFold from "./HomeFold.tsx";
import AttentionCardHost from "./AttentionCardHost.tsx";
import { SpendingBar, CashFlowTrendChart, BalanceTrendChart } from "./HomeCharts.tsx";
import { HealthRail } from "./HomePlanningCards.tsx";
import { InsightCard } from "./AiInsightCard.tsx";
import { TransactionEditDialogs, useTransactionEditing } from "../../components/TransactionEditing/index.tsx";
import { FirstTransactionDashboard } from "./FirstTransactionDashboard.tsx";
import { DashboardPeriodHeader } from "./DashboardPeriodHeader.tsx";
import { type PeriodComparisonSummary, FinancialOverview } from "./HomeSummary.tsx";

// ── Spending breakdown bar ─────────────────────────────────────────────

// ── Analysis card (AI insight) ─────────────────────────────────────────

// ── Main dashboard content ──────────────────────────────────────────────

/**
 * Four shortcuts into the capture sheet and the planned expenses, as separate tiles: an icon in its
 * colour and one word, the same words the capture sheet uses (Dépense, Revenu, Transfert).
 */
function DashboardQuickActions() {
  const { t } = useTranslation();
  const openCapture = useOpenCaptureSheet();
  const tile = "flex min-h-[4.5rem] min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-1 py-2 text-center text-xs font-medium leading-tight text-foreground transition-colors hover:bg-muted";
  const icon = "flex h-9 w-9 items-center justify-center rounded-full";
  return (
    <nav aria-label={t("dashboard.quickActions")} className="grid grid-cols-4 gap-2">
      <button type="button" className={tile} onClick={() => openCapture("transaction", "expense")}>
        <span className={`${icon} bg-negative-wash text-negative`} aria-hidden="true"><ArrowUp className="h-4 w-4" /></span>
        {t("dashboard.addExpense")}
      </button>
      <button type="button" className={tile} onClick={() => openCapture("transaction", "income")}>
        <span className={`${icon} bg-positive-wash text-positive`} aria-hidden="true"><ArrowDown className="h-4 w-4" /></span>
        {t("dashboard.addIncome")}
      </button>
      <button type="button" className={tile} onClick={() => openCapture("transfer")}>
        <span className={`${icon} bg-ocean-wash text-ocean-primary`} aria-hidden="true"><ArrowRightLeft className="h-4 w-4" /></span>
        {t("dashboard.makeTransfer")}
      </button>
      <Link to="/planned-expenses" className={tile}>
        <span className={`${icon} bg-ocean-wash text-ocean-primary`} aria-hidden="true"><CalendarDays className="h-4 w-4" /></span>
        {t("dashboard.planExpense")}
      </Link>
    </nav>
  );
}

function DashboardContent({
  snapshot,
  canMutate,
  selectedAccountId,
  operations,
  operationsLoading,
  guiding,
}: {
  /** « Pour commencer » is above: one thing asks for attention at a time. */
  guiding: boolean;
  snapshot: FinancialStateSnapshot;
  canMutate: boolean;
  selectedAccountId: string;
  operations: readonly FinancialOperation[];
  operationsLoading: boolean;
}) {
  const { t } = useTranslation();
  const masterKey = useMasterKey();
  const [aiInsight, setAiInsight] = useState<AIResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiCapability, setAiCapability] = useState<AICapability | null>(null);
  const editing = useTransactionEditing();

  const periodStart = snapshot.periodStart;
  const periodEnd = Math.min(snapshot.periodEnd, snapshot.asOfTimestamp);
  const { data: allTransactions, isLoading: periodTransactionsLoading } = useTransactionsInRange(0, snapshot.asOfTimestamp);
  const periodOperations = useMemo(
    () => operations.filter((operation) => operation.timestamp >= periodStart && operation.timestamp <= periodEnd),
    [operations, periodEnd, periodStart],
  );
  const selectedAccount = selectedAccountId === "all"
    ? null
    : snapshot.accounts.find((account) => account.id === selectedAccountId && account.isActive) ?? null;
  const accountId = selectedAccount?.id ?? null;
  const scopedPeriodOperations = useMemo(
    () => selectAccountOperations(periodOperations, accountId),
    [accountId, periodOperations],
  );

  useEffect(() => {
    let active = true;
    void getAICapability()
      .then((capability) => {
        if (active) setAiCapability(capability);
      })
      .catch(() => {
        if (active) setAiCapability(null);
      });
    return () => {
      active = false;
    };
  }, [masterKey]);

  const categories = snapshot.categories;
  const activeBudgets = snapshot.budgets.filter((b) => !b.isArchived);
  const activeGoals = snapshot.goals.filter((g) => !g.isArchived);
  const accountDistribution = useMemo(() => selectAccountDistribution(snapshot), [snapshot]);
  const upcomingCommitments = useMemo(() => selectUpcomingCommitments(snapshot), [snapshot]);
  const activityCurrency = selectedAccount?.currency ?? snapshot.baseCurrency;
  const activitySummary = useMemo(() => summarizeMonthlyActivity({
    operations,
    start: periodStart,
    end: periodEnd,
    accountId,
    displayCurrency: activityCurrency,
  }), [accountId, activityCurrency, operations, periodEnd, periodStart]);
  const previousPeriod = computePrevPeriod(new Date(periodStart).getFullYear(), new Date(periodStart).getMonth() + 1);
  const previousStart = new Date(previousPeriod.year, previousPeriod.month - 1, 1).getTime();
  const previousEnd = new Date(previousPeriod.year, previousPeriod.month, 0, 23, 59, 59, 999).getTime();
  const previousActivitySummary = useMemo(() => summarizeMonthlyActivity({
    operations,
    start: previousStart,
    end: previousEnd,
    accountId,
    displayCurrency: activityCurrency,
  }), [accountId, activityCurrency, operations, previousEnd, previousStart]);
  const periodComparison = useMemo<PeriodComparisonSummary>(() => ({
    incomeChange: comparePeriodAmounts(activitySummary.received.minorUnits, previousActivitySummary.received.minorUnits),
    expenseChange: comparePeriodAmounts(activitySummary.spent.minorUnits, previousActivitySummary.spent.minorUnits),
  }), [activitySummary.received.minorUnits, activitySummary.spent.minorUnits, previousActivitySummary.received.minorUnits, previousActivitySummary.spent.minorUnits]);
  const overviewSnapshot = useMemo((): FinancialStateSnapshot => {
    return {
      ...snapshot,
      baseCurrency: activityCurrency,
      accounts: selectedAccount == null ? snapshot.accounts : [selectedAccount],
      totalBalance: selectedAccount?.balance ?? snapshot.totalBalance,
      periodIncome: activitySummary.received,
      periodExpenses: activitySummary.spent,
      netCashFlow: activitySummary.difference,
    };
  }, [activityCurrency, activitySummary.difference, activitySummary.received, activitySummary.spent, selectedAccount, snapshot]);

  const categorySpending = useMemo(() => {
    const items = selectExpensesByCategory(scopedPeriodOperations, { start: periodStart, end: periodEnd }, overviewSnapshot.baseCurrency)
      .map((item) => {
        const category = categories.find((candidate) => candidate.id === item.categoryId);
        return { ...item, name: item.categoryId === UNCATEGORIZED_CATEGORY_ID ? t("operations.uncategorized") : category == null ? t("common.unknown") : categoryDisplayName(category, t) };
      });
    return { items, total: items.reduce((sum, item) => sum + item.amount.minorUnits, 0), currency: overviewSnapshot.baseCurrency };
  }, [categories, overviewSnapshot.baseCurrency, periodEnd, periodStart, scopedPeriodOperations, t]);

  const cashFlowSeries = useMemo(
    () => selectCashFlowTimeline(scopedPeriodOperations, { start: periodStart, end: periodEnd }, 8, accountId),
    [accountId, scopedPeriodOperations, periodStart, periodEnd],
  );
  const balanceSeries = useMemo(
    () => selectBalanceTimeline(overviewSnapshot.totalBalance, scopedPeriodOperations, { start: periodStart, end: periodEnd }, 10, accountId ?? undefined),
    [accountId, overviewSnapshot.totalBalance, periodEnd, periodStart, scopedPeriodOperations],
  );
  const recentMovements = useMemo(
    () => selectRecentMovements(operations, { accountId, end: periodEnd, limit: RECENT_MOVEMENT_LIMIT }),
    [accountId, operations, periodEnd],
  );
  const transactionsById = useMemo(() => indexTransactionsById(allTransactions ?? []), [allTransactions]);

  // load AI insight
  const handleAiInsight = async () => {
    if (aiLoading || aiCapability?.available !== true) return;
    setAiLoading(true);
    try {
      const result = await requestInsight("insight", overviewSnapshot, masterKey);
      setAiInsight(result);
    } catch {
      setAiInsight({
        unavailable: true,
        taskType: "reasoning",
        message: t("dashboard.insightLoadFailed"),
      });
    } finally {
      setAiLoading(false);
    }
  };

  const currency = overviewSnapshot.totalBalance.currency;
  const asOfDayStart = new Date(snapshot.asOfTimestamp).setHours(0, 0, 0, 0);

  const layout = selectHomeLayout({ canMutate });
  const sections: Record<HomeSectionId, ReactNode> = {
    summary: (
          <FinancialOverview
            snapshot={overviewSnapshot}
            isCurrentPeriod={canMutate}
            comparison={selectedAccount == null ? periodComparison : null}
            accountName={selectedAccount?.name ?? null}
            activityContext={{ start: periodStart, end: periodEnd, accountId }}
          />
    ),
    quickActions: canMutate ? <DashboardQuickActions /> : null,
    attention: guiding ? null : <AttentionCardHost snapshot={snapshot} />,
    recentMovements: (
      <RecentMovements
        snapshot={snapshot}
        movements={recentMovements}
        transactionsById={transactionsById}
        canMutate={canMutate}
        loading={operationsLoading || periodTransactionsLoading}
        activityContext={{ start: periodStart, end: periodEnd, ...(accountId == null ? {} : { accountId }) }}
        onEdit={editing.startEdit}
        onDelete={editing.startDelete}
      />
    ),
    assistant: <AssistantCard />,
    learn: <LearnCard />,
    charts: (
          <section aria-label={t("dashboard.analyticsOverview")} className="grid gap-3 xl:grid-cols-2">
            <Card className="interactive-surface metric-surface xl:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">{t("dashboard.balanceTrend")}</CardTitle>
                <Button asChild variant="ghost" size="sm"><Link to="/operations" search={accountId == null ? {} : { accountId }}>{t("dashboard.viewAll")}</Link></Button>
              </CardHeader>
              <CardContent>
                {operationsLoading ? <Skeleton className="h-52 w-full" /> : <BalanceTrendChart points={balanceSeries} currency={currency} periodStart={periodStart} accountId={accountId} />}
              </CardContent>
            </Card>
            <Card className="interactive-surface metric-surface">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">{t("dashboard.cashFlowTrend")}</CardTitle>
                <TrendingUp className="h-4 w-4 text-ocean-primary" />
              </CardHeader>
              <CardContent>
                {operationsLoading ? (
                  <Skeleton className="h-48 w-full" />
                ) : (
                  <CashFlowTrendChart points={cashFlowSeries} currency={currency} accountId={accountId} />
                )}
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
                        accountId={accountId}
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
    ),
    planningCards: (
      <>
          <HealthRail
            activeBudgets={activeBudgets}
            activeGoals={activeGoals}
            snapshot={snapshot}
          />

          {/* ── Two-column layout on desktop ── */}
          <section className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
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

            {selectedAccount == null && accountDistribution.length > 1 && (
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

            {/* Budgets */}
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
                        <div className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-1 min-w-0">
                            <span className="truncate">{budget.name}</span>
                            <Badge variant="outline" className="text-xs px-1.5 py-0 h-4 font-normal shrink-0">
                              {cat?.name ?? t("common.unknown")}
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

          {/* ── Goals (full width) ── */}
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
      </>
    ),
    aiInsight: (
      <>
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
    ),
  };

  return (
    <div className="space-y-4">
      {layout.aboveFold.map((id) => <Fragment key={id}>{sections[id]}</Fragment>)}
      <HomeFold>
        {layout.belowFold.map((id) => <Fragment key={id}>{sections[id]}</Fragment>)}
      </HomeFold>

      <TransactionEditDialogs editing={editing} categories={snapshot.categories} />
    </div>
  );
}

// ── Summary card sub-component ───────────────────────────────────────────

// ── Export default ────────────────────────────────────────────────────────
export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const isCurrent = selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1;

  const currentQuery = useFinancialState();
  const hasMovementQuery = useHasAnyMoneyMovement();
  const firstSessionQuery = useFirstSessionState();
  const updateFirstSession = useUpdateFirstSession();
  // Kept after it is stored as over, so the last step is seen done before the guide goes away.
  const [finishedGuide, setFinishedGuide] = useState<Guide | null>(null);
  const lastGuideStep = useRef<GuideStep | null | undefined>(undefined);
  const defaultAccountNames = [...new Set([...i18n.languages.map((language) => t("captureSheet.cashName", { lng: language })), "Cash", "Espèces"])];
  const operationsQuery = useFinancialOperations({ enabled: hasMovementQuery.data === true });
  const openCaptureSheet = useOpenCaptureSheet();
  const historicalQuery = useHistoricalState(selectedYear, selectedMonth);

  const { data: snapshot, isLoading, error } = isCurrent ? currentQuery : historicalQuery;

  const guide = currentQuery.data == null || hasMovementQuery.data == null || firstSessionQuery.isLoading ? null : selectGuide({
    snapshot: currentQuery.data,
    hasMovement: hasMovementQuery.data,
    state: firstSessionQuery.data ?? null,
    defaultAccountNames,
  });
  const guideFinished = guide != null && guide.next == null;
  const storeGuide = updateFirstSession.mutate;
  useEffect(() => {
    if (!guideFinished) return;
    setFinishedGuide(guide);
    storeGuide({ completed: true });
    // Only the moment it becomes finished counts; the guide itself is a new object at each render.
  }, [guideFinished, storeGuide]);
  const closeGuide = () => {
    if (guide != null) storeGuide({ completed: true, planLater: !guide.done.plan });
    setFinishedGuide(null);
  };

  const goPrev = () => {
    if (selectedMonth === 1) {
      setSelectedYear((y) => y - 1);
      setSelectedMonth(12);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (selectedMonth === 12) {
      setSelectedYear((y) => y + 1);
      setSelectedMonth(1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const goCurrent = () => {
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth() + 1);
  };

  if (currentQuery.isLoading || hasMovementQuery.isLoading || operationsQuery.isLoading) {
    return (
      <main aria-label={t("dashboard.title")} className="app-page">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </main>
    );
  }

  if (currentQuery.error != null || operationsQuery.error != null || currentQuery.data == null) {
    const loadError = currentQuery.error ?? operationsQuery.error;
    return (
      <main aria-label={t("dashboard.title")} className="app-page flex min-h-[60vh] items-center justify-center">
        <AppFaultPanel
          faultCode={classifyAppError(loadError, "dashboard_load")}
          surfaceId="dashboard"
          onRetry={() => { void Promise.all([currentQuery.refetch(), operationsQuery.refetch()]); }}
        />
      </main>
    );
  }

  const activeAccountCount = currentQuery.data.accounts.filter((account) => account.isActive).length;
  if (firstSessionQuery.isLoading) return null;
  const shownGuide = guide ?? finishedGuide;
  const startGuide = shownGuide == null ? null : (
    <StartGuide guide={shownGuide} snapshot={currentQuery.data} defaultAccountNames={defaultAccountNames} lastStep={lastGuideStep} asPage={hasMovementQuery.data !== true} onClose={closeGuide} />
  );
  if (startGuide != null && hasMovementQuery.data !== true) return <main aria-label={t("dashboard.title")} className="app-page">{startGuide}</main>;
  const dashboardMode = getDashboardMode(hasMovementQuery.data === true);
  if (dashboardMode === "first-transaction") {
    return <FirstTransactionDashboard snapshot={currentQuery.data} accountCount={activeAccountCount} />;
  }

  if (isLoading) {
    return (
      <main aria-label={t("dashboard.title")} className="app-page">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-3 lg:grid-cols-[minmax(18rem,0.85fr)_minmax(0,1.65fr)]">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
        <Card>
          <CardHeader><Skeleton className="h-5 w-32" /></CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </CardContent>
        </Card>
      </main>
    );
  }

  if (error != null || snapshot == null) {
    return (
      <main aria-label={t("dashboard.title")} className="app-page flex min-h-[60vh] items-center justify-center">
        <AppFaultPanel
          faultCode={classifyAppError(error, "dashboard_load")}
          surfaceId="dashboard"
          onRetry={() => { void historicalQuery.refetch(); }}
        />
      </main>
    );
  }

  const effectiveSelectedAccountId = selectedAccountId === "all" || snapshot.accounts.some(
    (account) => account.id === selectedAccountId && account.isActive,
  ) ? selectedAccountId : "all";

  return (
    <main aria-label={t("dashboard.title")} className="app-page">
      {startGuide ?? <DeviceUnlockOffer />}
      <DashboardPeriodHeader
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        isCurrent={isCurrent}
        onPrevious={goPrev}
        onNext={goNext}
        onCurrent={goCurrent}
        accounts={currentQuery.data.accounts.filter((account) => account.isActive)}
        selectedAccountId={effectiveSelectedAccountId}
        onAccountChange={setSelectedAccountId}
        nudge={isCurrent && startGuide == null ? homeNudge(currentQuery.data, operationsQuery.data ?? [], Date.now()) : null}
        onAddMovement={() => openCaptureSheet("transaction", "expense")}
      />

      <DashboardContent
        guiding={startGuide != null}
        snapshot={snapshot}
        canMutate={isCurrent}
        selectedAccountId={effectiveSelectedAccountId}
        operations={operationsQuery.data ?? []}
        operationsLoading={operationsQuery.isLoading}
      />
    </main>
  );
}

// ── Period comparison ────────────────────────────────────────────────────
