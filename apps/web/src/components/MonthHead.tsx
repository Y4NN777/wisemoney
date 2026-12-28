import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { monthOf, stepMonth, type Month } from "@/analytics/dateRanges.ts";
import { Button } from "./ui/button.tsx";

type MonthHeadProps = {
  id: string;
  month: Month;
  onChange: (month: Month) => void;
  /** The title of its own page, on the deep blue head. */
  onStage?: boolean;
};

/** The month as a title, with the arrows that change it. What stands under it, and only that, follows. */
export default function MonthHead({ id, month, onChange, onStage = false }: MonthHeadProps) {
  const { t } = useTranslation();
  const today = monthOf(Date.now());
  const isCurrent = month.year === today.year && month.month === today.month;
  const Title = onStage ? "h1" : "h2";
  const arrow = onStage ? "onStage" : "ghost";
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Title id={id} aria-live="polite" className={`font-bold leading-tight tracking-tight ${onStage ? "text-[2.125rem]" : "text-[1.625rem]"}`}>
        {t(`dashboard.months.${month.month - 1}`)}{month.year === today.year ? "" : ` ${month.year}`}
      </Title>
      <div className="-mr-3 flex shrink-0">
        <Button type="button" variant={arrow} size="icon" onClick={() => onChange(stepMonth(month, -1))} aria-label={t("dashboard.previousMonth")}><ChevronLeft aria-hidden="true" /></Button>
        <Button type="button" variant={arrow} size="icon" onClick={() => onChange(stepMonth(month, 1))} aria-label={t("dashboard.nextMonth")} disabled={isCurrent}><ChevronRight aria-hidden="true" /></Button>
      </div>
    </div>
  );
}
