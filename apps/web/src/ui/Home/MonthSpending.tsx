import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ReceiptText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UNCATEGORIZED_CATEGORY_ID, type DateRange } from "@/analytics/dashboard.ts";
import type { Month } from "@/analytics/dateRanges.ts";
import IconTile from "@/components/IconTile.tsx";
import MonthHead from "@/components/MonthHead.tsx";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { categoryIcon } from "@/lib/categoryIcon.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";
import { formatMoney, moneyParts } from "@/money/money.ts";
import { selectMonthSpending } from "./homeSelectors.ts";

/** In the order of the rows below the bar; the last one is every other category. */
const SEGMENTS = ["bg-hare-stage dark:bg-ocean-primary", "bg-ochre", "bg-ocean-primary/45"] as const;

type MonthSpendingProps = {
  snapshot: FinancialStateSnapshot;
  operations: readonly FinancialOperation[];
  month: Month;
  range: DateRange;
  onMonthChange: (month: Month) => void;
  /** The rest of the month, folded. */
  children: ReactNode;
};

/** What was spent in the month, and on what. */
export default function MonthSpending({ snapshot, operations, month, range, onMonthChange, children }: MonthSpendingProps) {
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
            {categories.map((item, index) => <span key={item.categoryId} className={`min-w-1.5 rounded-sm ${SEGMENTS[index] ?? ""}`} style={{ flexGrow: item.amount.minorUnits, flexBasis: 0 }} />)}
            {others.minorUnits > 0 && <span className="min-w-1.5 rounded-sm bg-muted-foreground" style={{ flexGrow: others.minorUnits, flexBasis: 0 }} />}
          </div>
          <ul>
            {categories.map((item) => {
              const category = snapshot.categories.find((candidate) => candidate.id === item.categoryId);
              const uncategorized = item.categoryId === UNCATEGORIZED_CATEGORY_ID;
              return (
                <li key={item.categoryId}>
                  <Link to="/operations" search={{ ...(uncategorized ? { kind: "expense" as const } : { categoryId: item.categoryId }), start: range.start, end: range.end }} className="flex min-h-18 items-center gap-4 rounded-md transition-colors hover:bg-accent/60">
                    <IconTile large icon={uncategorized ? ReceiptText : categoryIcon(category)} />
                    <span className="min-w-0 flex-1 break-words text-[1.0625rem] font-semibold leading-tight">{uncategorized ? t("operations.uncategorized") : category == null ? t("common.unknown") : categoryDisplayName(category, t)}</span>
                    <span className="max-w-[55%] break-words text-right font-bold tabular-nums">{formatMoney(item.amount)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {children}
    </section>
  );
}
