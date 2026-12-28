import type { BalancePoint, DateRange } from "@/analytics/dashboard.ts";

/** In a 100 × 100 box: the line stops before the right edge, and leaves the bottom to the dates. */
const END_X = 90;
const TOP = 15;
const BOTTOM = 60;

/** The balance as a soft line: level at every point, so it never dips under a value that was not reached. */
export function balanceCurve(points: readonly BalancePoint[], range: DateRange): { line: string; area: string; end: { x: number; y: number } } {
  const balances = points.map((point) => point.balance);
  const highest = Math.max(...balances);
  const spread = highest - Math.min(...balances);
  const span = Math.max(1, range.end - range.start);
  const round = (value: number) => Math.round(value * 10) / 10;
  const dots = points.map((point) => ({
    x: round(((point.timestamp - range.start) / span) * END_X),
    y: spread === 0 ? (TOP + BOTTOM) / 2 : round(TOP + ((highest - point.balance) / spread) * (BOTTOM - TOP)),
  }));
  const [first = { x: 0, y: (TOP + BOTTOM) / 2 }, ...rest] = dots;
  let line = `M${first.x} ${first.y}`;
  let previous = first;
  for (const dot of rest) {
    const middle = round((previous.x + dot.x) / 2);
    line += ` C${middle} ${previous.y} ${middle} ${dot.y} ${dot.x} ${dot.y}`;
    previous = dot;
  }
  return { line, area: `${line} V100 H0 Z`, end: previous };
}
