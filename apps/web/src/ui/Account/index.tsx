import { useMemo, useState, type ReactNode } from "react";
import { Link, Navigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { selectAccountOperations } from "@/analytics/dashboard.ts";
import { monthOf, monthRange } from "@/analytics/dateRanges.ts";
import { summarizeMonthlyActivity } from "@/analytics/operations.ts";
import MonthHead from "@/components/MonthHead.tsx";
import { MORE_LINK } from "@/components/moreLink.ts";
import { operationTitleIn, operationWhen } from "@/components/Movements/describe.ts";
import MovementRow from "@/components/Movements/MovementRow.tsx";
import MovementSheet from "@/components/Movements/MovementSheet.tsx";
import StageAmount from "@/components/StageAmount.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import AppFaultPanel from "@/errors/AppFaultPanel.tsx";
import { classifyAppError } from "@/errors/diagnostics.ts";
import { useFinancialOperations, useFinancialState } from "@/hooks/useFinancialState.ts";
import { formatMoney } from "@/money/money.ts";
import { Route } from "@/routes/account.tsx";

/** Enough to recognise the month; the whole list, with its search, is Activity's. */
const SHOWN_MOVEMENTS = 20;

/** One account: what it holds, what came in and went out this month, and its movements. */
export default function Account() {
  const { t, i18n } = useTranslation();
  const params: unknown = Route.useParams();
  const { accountId } = params as { accountId: string };
  const stateQuery = useFinancialState();
  const operationsQuery = useFinancialOperations();
  const [month, setMonth] = useState(() => monthOf(Date.now()));
  const [opened, setOpened] = useState<FinancialOperation | null>(null);
  const snapshot = stateQuery.data;
  const account = snapshot?.accounts.find((item) => item.id === accountId);
  const range = useMemo(() => monthRange(month, snapshot?.asOfTimestamp ?? Date.now()), [month, snapshot?.asOfTimestamp]);
  const movements = useMemo(
    () => selectAccountOperations(operationsQuery.data ?? [], accountId)
      .filter((operation) => operation.timestamp >= range.start && operation.timestamp <= range.end)
      .sort((left, right) => right.timestamp - left.timestamp || right.id.localeCompare(left.id)),
    [accountId, operationsQuery.data, range],
  );

  const error = stateQuery.error ?? operationsQuery.error;
  if (error != null) {
    return (
      <main className="app-page flex min-h-[60vh] items-center justify-center">
        <AppFaultPanel
          faultCode={classifyAppError(error, "dashboard_load")}
          surfaceId="dashboard"
          onRetry={() => { void Promise.all([stateQuery.refetch(), operationsQuery.refetch()]); }}
        />
      </main>
    );
  }
  if (snapshot == null || operationsQuery.data == null) return <main className="app-page"><Skeleton className="h-40 w-full" /></main>;
  if (account == null) return <Navigate to="/" replace />;

  const summary = summarizeMonthlyActivity({ operations: movements, ...range, accountId, displayCurrency: account.currency });
  const locale = i18n.resolvedLanguage ?? i18n.language;

  return (
    <main className="pb-6">
      <div className="home-hero -mt-4 pb-11 pt-2 text-white md:-mt-6 md:pt-4">
        <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 font-semibold"><ArrowLeft className="h-5 w-5" aria-hidden="true" />{t("nav.home")}</Link>
        <h1 className="mt-3 min-w-0">
          <span className="block break-words text-lg text-white/90">{account.name}</span>{" "}
          <StageAmount amount={account.balance} />
        </h1>
      </div>

      <div className="mt-9 space-y-11">
        <section aria-labelledby="account-month">
          <MonthHead id="account-month" month={month} onChange={setMonth} />
          <dl className="mt-2 grid grid-cols-2 gap-4">
            <Flow name={t("account.in")} className="text-positive">{formatMoney(summary.received)}</Flow>
            <Flow name={t("account.out")}>{formatMoney(summary.spent)}</Flow>
          </dl>
        </section>

        <section aria-labelledby="account-movements">
          <h2 id="account-movements" className="mb-1 text-[1.625rem] font-bold leading-tight tracking-tight">{t("account.movements")}</h2>
          {movements.length === 0 ? <p className="py-3 text-muted-foreground">{t("dashboard.noTransactions")}</p> : (
            <>
              <ul>
                {movements.slice(0, SHOWN_MOVEMENTS).map((operation) => (
                  <MovementRow
                    key={operation.id}
                    open
                    operation={operation}
                    snapshot={snapshot}
                    accountId={accountId}
                    title={operationTitleIn(accountId, operation, snapshot, t)}
                    detail={operationWhen(operation, Date.now(), locale, t)}
                    onOpen={() => setOpened(operation)}
                  />
                ))}
              </ul>
              <Link to="/operations" search={{ accountId, ...range }} className={MORE_LINK}>
                {t("dashboard.viewAll")}<ChevronRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </>
          )}
        </section>
      </div>
      <MovementSheet operation={opened} snapshot={snapshot} accountId={accountId} onClose={() => setOpened(null)} />
    </main>
  );
}

function Flow({ name, className = "", children }: { name: string; className?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className={`break-words text-xl font-bold tabular-nums ${className}`}>{children}</dd>
    </div>
  );
}
