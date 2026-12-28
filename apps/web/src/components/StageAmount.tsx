import { moneyParts, type Money } from "@/money/money.ts";

/** The longer the number, the smaller, so it stays on one line of a phone. */
const SIZES: readonly [maxLength: number, className: string][] = [
  [7, "text-[min(16vw,4.5rem)]"],
  [10, "text-[min(12vw,4.5rem)]"],
  [14, "text-[min(9vw,4rem)]"],
  [Infinity, "text-[min(7vw,3.5rem)]"],
];

/** The one loud amount of a page, on its deep blue head, with the currency said quietly. */
export default function StageAmount({ amount }: { amount: Money }) {
  const { number, currency, currencyFirst } = moneyParts(amount);
  const size = SIZES.find(([maxLength]) => number.length <= maxLength)?.[1] ?? "";
  const unit = <span className="text-[0.34em] font-semibold tracking-normal">{currency}</span>;
  return (
    <span className={`block font-bold leading-[1.05] tracking-tight tabular-nums ${size}`}>
      {currencyFirst && <>{unit} </>}<span className="whitespace-nowrap">{number}</span>{!currencyFirst && <> {unit}</>}
    </span>
  );
}
