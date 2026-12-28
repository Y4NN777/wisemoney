import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { DateRange } from "@/analytics/dashboard.ts";
import type { Month } from "@/analytics/dateRanges.ts";
import { categoryColor } from "@/components/categoryColor.ts";
import CategorySpending from "@/components/CategorySpending.tsx";
import MonthHead from "@/components/MonthHead.tsx";
import { MORE_LINK } from "@/components/moreLink.ts";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { moneyParts } from "@/money/money.ts";
import { monthSearch } from "@/routes/month.tsx";
import { SHOWN_CATEGORIES, selectMonthSpending } from "./homeSelectors.ts";

type MonthSpendingProps = {
  snapshot: FinancialStateSnapshot;
  operations: readonly FinancialOperation[];
  month: Month;
  range: DateRange;
  onMonthChange: (month: Month) => void;
};

/** What was spent in the month, and on what. The rest of the month has its own page. */
export default function MonthSpending({ snapshot, operations, month, range, onMonthChange }: MonthSpendingProps) {
  const { t } = useTranslation();
  const { spent, categories, others } = selectMonthSpending(operations, range, snapshot.baseCurrency);
  const { number, currency, currencyFirst } = moneyParts(spent);
  const unit = <span className="text-[0.45em]">{currency}</span>;
  return (
    <section aria-labelledby="home-month">
      <MonthHead id="home-month" month={month} onChange={onMonthChange} />
      <p className="mt-2">
        <span className="block break-words text-[min(2.375rem,10vw)] font-bold leading-tight tracking-tight tabular-nums">{currencyFirst && <>{unit} </>}{number}{!currencyFirst && <> {unit}</>}</span>{" "}
        <span className="text-[1.0625rem] text-muted-foreground">{t("dashboard.spent")}</span>
      </p>
      {categories.length > 0 && (
        <>
          <div aria-hidden="true" className="mb-3 mt-5 flex h-3.5 gap-1 overflow-hidden rounded-full">
            {categories.map((item, index) => <span key={item.categoryId} className={`min-w-1.5 rounded-sm ${categoryColor(index)}`} style={{ flexGrow: item.amount.minorUnits, flexBasis: 0 }} />)}
            {others.minorUnits > 0 && <span className={`min-w-1.5 rounded-sm ${categoryColor(SHOWN_CATEGORIES)}`} style={{ flexGrow: others.minorUnits, flexBasis: 0 }} />}
          </div>
          <CategorySpending items={categories} categories={snapshot.categories} range={range} />
        </>
      )}
      <Link to="/month" search={monthSearch(month)} className={MORE_LINK}>{t("dashboard.wholeMonth")}<ChevronRight className="h-5 w-5" aria-hidden="true" /></Link>
    </section>
  );
}
