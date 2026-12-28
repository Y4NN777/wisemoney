import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { monthOf, stepMonth, type Month } from "@/analytics/dateRanges.ts";
import { Button } from "./ui/button.tsx";

type MonthHeadProps = {
  id: string;
  month: Month;
  onChange: (month: Month) => void;
};

/** The month as a title, with the arrows that change it. What stands under it, and only that, follows. */
export default function MonthHead({ id, month, onChange }: MonthHeadProps) {
  const { t } = useTranslation();
  const today = monthOf(Date.now());
  const isCurrent = month.year === today.year && month.month === today.month;
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h2 id={id} aria-live="polite" className="text-[1.625rem] font-bold leading-tight tracking-tight">
        {t(`dashboard.months.${month.month - 1}`)}{month.year === today.year ? "" : ` ${month.year}`}
      </h2>
      <div className="-mr-3 flex shrink-0">
        <Button type="button" variant="ghost" size="icon" onClick={() => onChange(stepMonth(month, -1))} aria-label={t("dashboard.previousMonth")}><ChevronLeft aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" onClick={() => onChange(stepMonth(month, 1))} aria-label={t("dashboard.nextMonth")} disabled={isCurrent}><ChevronRight aria-hidden="true" /></Button>
      </div>
    </div>
  );
}
