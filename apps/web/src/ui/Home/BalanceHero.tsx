import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { selectBalanceTimeline } from "@/analytics/dashboard.ts";
import { monthOf, monthRange } from "@/analytics/dateRanges.ts";
import { balanceCurve } from "@/components/balanceCurve.ts";
import StageAmount from "@/components/StageAmount.tsx";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { selectCurrenciesLeftOut } from "./homeSelectors.ts";

/** About one point a day over a month. */
const CURVE_POINTS = 31;
/** Room on the right for the dot, and below for the dates. */
const CURVE_BOX = { right: 90, bottom: 60 };

type BalanceHeroProps = {
  snapshot: FinancialStateSnapshot;
  operations: readonly FinancialOperation[];
  onOpenAccounts: () => void;
};

/** « Vous avez … dans 3 comptes »: all the money, today, whatever month is read below. */
export default function BalanceHero({ snapshot, operations, onOpenAccounts }: BalanceHeroProps) {
  const { t, i18n } = useTranslation();
  const curve = useMemo(() => {
    const range = monthRange(monthOf(snapshot.asOfTimestamp), snapshot.asOfTimestamp);
    return balanceCurve(selectBalanceTimeline(snapshot.totalBalance, operations, range, CURVE_POINTS), range, CURVE_BOX);
  }, [operations, snapshot.asOfTimestamp, snapshot.totalBalance]);
  const accountCount = snapshot.accounts.filter((account) => account.isActive).length;
  const leftOut = selectCurrenciesLeftOut(snapshot);
  const month = new Date(snapshot.asOfTimestamp).toLocaleDateString(i18n.resolvedLanguage ?? i18n.language, { month: "short" });
  const dot = `M${curve.end.x} ${curve.end.y}h0`;

  return (
    <div className="home-hero -mt-4 pt-9 text-white md:-mt-6 md:pt-10">
      <section aria-label={t("dashboard.balanceSummary")}>
        <h1>
          <span className="block text-lg text-white/90">{t("dashboard.youHave")}</span>{" "}
          <StageAmount amount={snapshot.totalBalance} />
        </h1>
        <button type="button" onClick={onOpenAccounts} aria-haspopup="dialog" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[1.0625rem] font-semibold">
          {t("dashboard.inAccounts", { count: accountCount })}<ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
        {leftOut.length > 0 && (
          <p><Link to="/settings" search={{ panel: "money" }} className="inline-flex min-h-11 items-center underline underline-offset-4">{t("dashboard.withoutCurrencies", { currencies: leftOut.join(", ") })}</Link></p>
        )}
      </section>
      {/* The same figures, day by day, are on the month's page. */}
      <div aria-hidden="true" className="relative left-1/2 mt-1 h-36 w-screen -translate-x-1/2 pb-[7px] text-sm md:h-44">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full fill-none [stroke-linecap:round]">
          <path d={curve.area} className="fill-white/12" />
          <path d={curve.line} className="stroke-white stroke-3" vectorEffect="non-scaling-stroke" />
          <path d={dot} className="stroke-white stroke-[17]" vectorEffect="non-scaling-stroke" />
          <path d={dot} className="stroke-ochre stroke-[11]" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute bottom-4 left-4 md:left-6">{t("dashboard.monthStart", { month })}</span>
        <span className="absolute bottom-4 right-4 md:right-6">{t("dashboard.today")}</span>
      </div>
    </div>
  );
}
