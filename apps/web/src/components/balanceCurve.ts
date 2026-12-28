import type { BalancePoint, DateRange } from "@/analytics/dashboard.ts";

const TOP = 15;

type CurveDot = { x: number; y: number };

/**
 * In a 100 × 100 box, of which `box` says how far right the line goes and how low, to leave room for a dot or dates.
 * A soft line: level at every point, so it never dips under a value that was not reached.
 */
export function balanceCurve(points: readonly BalancePoint[], range: DateRange, box: { right: number; bottom: number }): { line: string; area: string; dots: CurveDot[]; end: CurveDot } {
  const balances = points.map((point) => point.balance);
  const highest = Math.max(...balances);
  const spread = highest - Math.min(...balances);
  const span = Math.max(1, range.end - range.start);
  const round = (value: number) => Math.round(value * 10) / 10;
  const dots = points.map((point) => ({
    x: round(((point.timestamp - range.start) / span) * box.right),
    y: spread === 0 ? (TOP + box.bottom) / 2 : round(TOP + ((highest - point.balance) / spread) * (box.bottom - TOP)),
  }));
  const [first = { x: 0, y: (TOP + box.bottom) / 2 }, ...rest] = dots;
  let line = `M${first.x} ${first.y}`;
  let previous = first;
  for (const dot of rest) {
    const middle = round((previous.x + dot.x) / 2);
    line += ` C${middle} ${previous.y} ${middle} ${dot.y} ${dot.x} ${dot.y}`;
    previous = dot;
  }
  return { line, area: `${line} V100 H0 Z`, dots, end: previous };
}
