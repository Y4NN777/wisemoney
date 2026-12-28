import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatSignedMoney } from "@/money/money.ts";
import GraphFigure from "./GraphFigure.tsx";
import type { MonthWeek } from "./monthFigures.ts";

/** Money in and out, week by week. Touching a week says its figures; it opens on the last one that has any. */
export default function WeeksGraph({ weeks, currency }: { weeks: readonly MonthWeek[]; currency: string }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<number | null>(null);
  const lastActive = weeks.reduce((found, week, position) => (week.received > 0 || week.spent > 0 ? position : found), 0);
  const index = Math.min(chosen ?? lastActive, weeks.length - 1);
  const highest = Math.max(1, ...weeks.flatMap((week) => [week.received, week.spent]));
  const name = (week: MonthWeek) => week.firstDay === week.lastDay ? t("month.day", { day: week.firstDay }) : t("month.days", { from: week.firstDay, to: week.lastDay });
  const figures = (week: MonthWeek) => [
    ...(week.received > 0 ? [formatSignedMoney({ minorUnits: week.received, currency })] : []),
    ...(week.spent > 0 ? [formatSignedMoney({ minorUnits: -week.spent, currency })] : []),
  ].join(" · ") || t("month.nothing");
  const week = weeks[index];
  if (week == null) return null;
  return (
    <GraphFigure title={name(week)} figure={figures(week)} rows={weeks.map((item) => [name(item), figures(item)])}>
      <div className="flex gap-1.5">
        {weeks.map((item, position) => (
          <button key={item.firstDay} type="button" aria-label={name(item)} aria-pressed={position === index} onClick={() => setChosen(position)} className="min-w-0 flex-1 rounded-lg px-1 pt-2 aria-pressed:bg-ocean-wash">
            <span aria-hidden="true" className="flex h-40 items-end justify-center gap-1">
              <span className="min-h-1 w-5 rounded-t-md bg-positive" style={{ height: `${(item.received / highest) * 100}%` }} />
              <span className="min-h-1 w-5 rounded-t-md bg-ochre" style={{ height: `${(item.spent / highest) * 100}%` }} />
            </span>
            <span aria-hidden="true" className="block py-2 text-sm text-muted-foreground">{item.firstDay === item.lastDay ? item.firstDay : `${item.firstDay}–${item.lastDay}`}</span>
          </button>
        ))}
      </div>
    </GraphFigure>
  );
}
