import { Link } from "@tanstack/react-router";
import { ReceiptText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UNCATEGORIZED_CATEGORY_ID, type CategoryExpense, type DateRange } from "@/analytics/dashboard.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { categoryIcon } from "@/lib/categoryIcon.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";
import { formatMoney } from "@/money/money.ts";
import IconTile from "./IconTile.tsx";
import Meter from "./Meter.tsx";
import { categoryColor } from "./categoryColor.ts";

type CategorySpendingProps = {
  items: readonly CategoryExpense[];
  categories: FinancialStateSnapshot["categories"];
  range: DateRange;
  /** Each with its share of the month, as a bar. */
  shares?: boolean;
};

/** What the money went to, largest first. Touching one shows its movements. */
export default function CategorySpending({ items, categories, range, shares = false }: CategorySpendingProps) {
  const { t } = useTranslation();
  return (
    <ul>
      {items.map((item, index) => {
        const category = categories.find((candidate) => candidate.id === item.categoryId);
        const uncategorized = item.categoryId === UNCATEGORIZED_CATEGORY_ID;
        return (
          <li key={item.categoryId}>
            <Link to="/operations" search={{ ...(uncategorized ? { kind: "expense" as const } : { categoryId: item.categoryId }), start: range.start, end: range.end }} className="flex min-h-18 items-center gap-4 rounded-md py-2 transition-colors hover:bg-accent/60">
              <IconTile large icon={uncategorized ? ReceiptText : categoryIcon(category)} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words text-[1.0625rem] font-semibold leading-tight">{uncategorized ? t("operations.uncategorized") : category == null ? t("common.unknown") : categoryDisplayName(category, t)}</span>
                  <span className="max-w-[60%] shrink-0 break-words text-right font-bold tabular-nums">{formatMoney(item.amount)}</span>
                </span>
                {shares && <span className="mt-2 block"><Meter percentage={item.share} fill={categoryColor(index)} /><span className="sr-only">{Math.round(item.share)} %</span></span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
