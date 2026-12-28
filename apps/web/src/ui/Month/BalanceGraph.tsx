import { useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import type { MoneyDTO } from "@/domain/financialState.ts";
import { formatMoney } from "@/money/money.ts";
import type { DayBalance } from "./monthFigures.ts";
import { balanceCurve } from "@/components/balanceCurve.ts";
import GraphFigure from "./GraphFigure.tsx";

type BalanceGraphProps = { opening: number; days: readonly DayBalance[]; currency: string; isCurrent: boolean };

/** The balance through the month. Sliding a finger over it, or the arrow keys, tells what was left that day. */
export default function BalanceGraph({ opening, days, currency, isCurrent }: BalanceGraphProps) {
  const { t, i18n } = useTranslation();
  const last = days.length - 1;
  const [chosen, setChosen] = useState(last);
  const index = Math.min(chosen, last);
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const money = (minorUnits: number) => formatMoney({ minorUnits, currency } satisfies MoneyDTO);
  const date = (timestamp: number) => new Date(timestamp).toLocaleDateString(locale, { day: "numeric", month: "long" });
  const curve = balanceCurve([{ timestamp: 0, balance: opening }, ...days.map((day, position) => ({ timestamp: position + 1, balance: day.balance }))], { start: 0, end: days.length }, { right: 100, bottom: 88 });
  const dot = curve.dots[index + 1] ?? curve.end;
  const said = isCurrent && index === last ? t("month.balanceToday") : t("month.balanceOn", { date: date(days[index]?.day ?? 0) });
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setChosen(Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) / box.width) * days.length) - 1)));
  };
  return (
    <GraphFigure
      title={said}
      figure={money(days[index]?.balance ?? 0)}
      rows={days.filter((day, position) => position === last || day.balance !== (days[position - 1]?.balance ?? opening)).map((day) => [date(day.day), money(day.balance)])}
    >
      <div onPointerDown={follow} onPointerMove={follow} className="relative h-44 cursor-pointer touch-pan-y rounded-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-ring">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="h-full w-full overflow-visible fill-none [stroke-linecap:round]">
          <path d={curve.area} className="fill-ocean-primary/13" />
          <path d={curve.line} className="stroke-ocean-primary stroke-4" vectorEffect="non-scaling-stroke" />
          <path d={`M${dot.x} ${dot.y}h0`} className="stroke-card stroke-[20]" vectorEffect="non-scaling-stroke" />
          <path d={`M${dot.x} ${dot.y}h0`} className="stroke-ochre stroke-[14]" vectorEffect="non-scaling-stroke" />
        </svg>
        <input type="range" min={0} max={last} value={index} onChange={(event) => setChosen(Number(event.target.value))} aria-label={t("month.chooseDay")} aria-valuetext={`${said} ${money(days[index]?.balance ?? 0)}`} className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
      </div>
      <p aria-hidden="true" className="mt-2 flex justify-between text-sm text-muted-foreground"><span>{last > 0 && date(days[0]?.day ?? 0)}</span><span>{isCurrent ? t("dashboard.today") : date(days[last]?.day ?? 0)}</span></p>
    </GraphFigure>
  );
}
