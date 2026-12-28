import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { selectExpensesByCategory } from "@/analytics/dashboard.ts";
import { monthOf, monthRange, stepMonth, type Month as CalendarMonth } from "@/analytics/dateRanges.ts";
import { summarizeMonthlyActivity } from "@/analytics/operations.ts";
import CategorySpending from "@/components/CategorySpending.tsx";
import Meter from "@/components/Meter.tsx";
import MonthHead from "@/components/MonthHead.tsx";
import { MORE_LINK } from "@/components/moreLink.ts";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import AppFaultPanel from "@/errors/AppFaultPanel.tsx";
import { classifyAppError } from "@/errors/diagnostics.ts";
import { useFinancialOperations, useFinancialState, useHistoricalState } from "@/hooks/useFinancialState.ts";
import { formatMoney } from "@/money/money.ts";
import { monthSearch, parseMonthSearch, Route } from "@/routes/month.tsx";
import BalanceGraph from "./BalanceGraph.tsx";
import Insight from "./Insight.tsx";
import { firstKnownDay, selectDailyBalances, selectMonthWeeks } from "./monthFigures.ts";
import { comparePeriodAmounts } from "./periodComparison.ts";
import { BudgetsAndGoals, SECTION_TITLE, Upcoming } from "./PlanRows.tsx";
import WeeksGraph from "./WeeksGraph.tsx";

function readMonth(value: string | undefined): CalendarMonth {
  const current = monthOf(Date.now());
  if (value == null) return current;
  const asked = { year: Number(value.slice(0, 4)), month: Number(value.slice(5)) };
  return asked.year > current.year || (asked.year === current.year && asked.month > current.month) ? current : asked;
}

/** A whole month: received against spent, the two graphs, where the money went, and the plans. */
export default function Month() {
  const rawSearch: unknown = Route.useSearch();
  const navigate = Route.useNavigate();
  const month = readMonth(parseMonthSearch(rawSearch as Record<string, unknown>).month);
  const current = monthOf(Date.now());
  const isCurrent = month.year === current.year && month.month === current.month;
  const stateQuery = useFinancialState();
  const operationsQuery = useFinancialOperations();
  const pastQuery = useHistoricalState(month.year, month.month, { enabled: !isCurrent });
  const today = stateQuery.data;
  const queries = [stateQuery, operationsQuery];
  const error = queries.find((query) => query.error != null)?.error;
  if (error != null) {
    return (
      <main className="app-page flex min-h-[60vh] items-center justify-center">
        <AppFaultPanel faultCode={classifyAppError(error, "dashboard_load")} surfaceId="dashboard" onRetry={() => { void Promise.all(queries.map((query) => query.refetch())); }} />
      </main>
    );
  }
  if (today == null || operationsQuery.data == null) return <main className="app-page"><Skeleton className="h-40 w-full" /></main>;
  return (
    <MonthPage
      month={month}
      today={today}
      recorded={isCurrent ? today : pastQuery.data}
      isCurrent={isCurrent}
      operations={operationsQuery.data}
      onMonthChange={(next) => { void navigate({ search: monthSearch(next), replace: true }); }}
    />
  );
}

type MonthPageProps = {
  month: CalendarMonth;
  today: FinancialStateSnapshot;
  /** What was on record when the month ended, for the AI reading; undefined while it is replayed. */
  recorded: FinancialStateSnapshot | undefined;
  isCurrent: boolean;
  operations: readonly FinancialOperation[];
  onMonthChange: (month: CalendarMonth) => void;
};

function MonthPage({ month, today, recorded, isCurrent, operations, onMonthChange }: MonthPageProps) {
  const { t, i18n } = useTranslation();
  const [graph, setGraph] = useState<"balance" | "flows">("balance");
  const currency = today.baseCurrency;
  const figures = useMemo(() => {
    const range = monthRange({ year: month.year, month: month.month }, today.asOfTimestamp);
    const before = monthRange(stepMonth(month, -1), today.asOfTimestamp);
    const summary = (bounds: typeof range) => summarizeMonthlyActivity({ operations, ...bounds, accountId: null, displayCurrency: currency });
    return { range, now: summary(range), before: summary(before), weeks: selectMonthWeeks(operations, range, currency), categories: selectExpensesByCategory(operations, range, currency) };
  }, [currency, month.month, month.year, operations, today.asOfTimestamp]);
  const { range, now, before, weeks, categories } = figures;
  const balances = useMemo(() => selectDailyBalances({ balance: today.totalBalance, asOf: today.asOfTimestamp }, operations, range, firstKnownDay(today.accounts, operations)), [operations, range, today]);
  // Before the first account there is no balance to tell, only what was noted for those days.
  const shownGraph = balances == null ? "flows" : graph;
  const highest = Math.max(now.received.minorUnits, now.spent.minorUnits);
  const difference = now.difference.minorUnits;
  const previousName = new Date(range.start - 1).toLocaleDateString(i18n.resolvedLanguage ?? i18n.language, { month: "long" });
  const comparisons = ([["spent", now.spent, before.spent], ["received", now.received, before.received]] as const).flatMap(([side, amount, previous]) => {
    // Nothing the month before is most often a month before WiseMoney: there is nothing to compare with. Nor with a month that lacks a currency.
    if (previous.minorUnits === 0 || before.missingCurrencies.length > 0 || now.missingCurrencies.length > 0) return [];
    const change = comparePeriodAmounts(amount.minorUnits, previous.minorUnits);
    const way = change.kind === "same" ? "same" : change.kind === "increase" ? "more" : "less";
    return [t(`month.compare.${side}.${way}`, { amount: formatMoney({ minorUnits: change.difference, currency }), month: previousName })];
  });

  return (
    <main className="pb-6">
      <div className="home-hero -mt-4 pb-10 pt-2 text-white md:-mt-6 md:pt-4">
        <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 font-semibold"><ArrowLeft className="h-5 w-5" aria-hidden="true" />{t("nav.home")}</Link>
        <div className="mt-2"><MonthHead id="month-title" month={month} onChange={onMonthChange} onStage /></div>
        <dl className="mt-4 space-y-4">
          {([["received", now.received, "bg-stage-in"], ["spent", now.spent, "bg-ochre"]] as const).map(([side, amount, fill]) => (
            <div key={side}>
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3"><dt className="text-[1.0625rem]">{t(`month.${side}`)}</dt><dd className="break-words text-[1.375rem] font-bold tabular-nums">{formatMoney(amount)}</dd></div>
              <Meter percentage={highest === 0 ? 0 : (amount.minorUnits / highest) * 100} fill={fill} size="h-4" track="bg-white/16" />
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-11 lg:grid-cols-2">
        <div className="space-y-11">
          <section aria-label={t("dashboard.periodDifference")}>
            <p className="text-xl font-semibold leading-snug">
              {highest === 0 ? t("month.nothing") : difference === 0 ? t("month.even") : <><b className={difference > 0 ? "text-positive" : "text-negative"}>{formatMoney({ minorUnits: Math.abs(difference), currency })}</b> {t(difference > 0 ? "month.moreIn" : "month.moreOut")}</>}
            </p>
            {comparisons.map((text) => <p key={text} className="mt-1.5 text-muted-foreground">{text}</p>)}
            {now.missingCurrencies.length > 0 && <Link to="/settings" search={{ panel: "money" }} className="mt-1.5 inline-flex min-h-11 items-center font-semibold text-attention underline underline-offset-4">{t("dashboard.withoutCurrencies", { currencies: now.missingCurrencies.join(", ") })}</Link>}
          </section>

          {(balances != null || highest > 0) && <section aria-label={t(shownGraph === "balance" ? "month.balance" : "month.flows")}>
            {balances != null && (
              <div role="group" aria-label={t("month.graph")} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {(["balance", "flows"] as const).map((kind) => (
                  <button key={kind} type="button" aria-pressed={shownGraph === kind} onClick={() => setGraph(kind)} className="min-h-11 rounded-md px-1 font-semibold leading-tight text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm">{t(`month.${kind}`)}</button>
                ))}
              </div>
            )}
            {balances != null && shownGraph === "balance"
              ? <BalanceGraph key={range.start} {...balances} currency={currency} isCurrent={isCurrent} />
              : <WeeksGraph key={range.start} weeks={weeks} currency={currency} />}
          </section>}
        </div>

        <div className="space-y-11">
          <section aria-labelledby="month-spending">
            <h2 id="month-spending" className={SECTION_TITLE}>{t("month.whereItWent")}</h2>
            {categories.length === 0 ? <p className="py-3 text-muted-foreground">{t("dashboard.categoryNone")}</p> : <CategorySpending items={categories} categories={today.categories} range={range} shares />}
            <Link to="/operations" search={{ start: range.start, end: range.end }} className={MORE_LINK}>{t("month.movements")}<ChevronRight className="h-5 w-5" aria-hidden="true" /></Link>
          </section>
          <BudgetsAndGoals snapshot={today} month={monthSearch(month).month ?? ""} isCurrent={isCurrent} />
          {isCurrent && <Upcoming snapshot={today} />}
          {recorded != null && <Insight key={range.start} snapshot={{ ...recorded, periodIncome: now.received, periodExpenses: now.spent, netCashFlow: now.difference }} />}
        </div>
      </div>
    </main>
  );
}
