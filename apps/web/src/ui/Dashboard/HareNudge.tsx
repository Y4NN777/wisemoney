import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import HareHead from "../../mascot/HareHead.tsx";
import { formatMoney } from "./format.ts";
import type { HomeNudge } from "./homeNudge.ts";

/** What is worth the hare's voice: money to pay, or money coming back. The rest is a plain line in the header. */
export type SpokenNudge = Extract<HomeNudge, { kind: "due" | "receivable" }>;

export function isSpoken(nudge: HomeNudge | null): nudge is SpokenNudge {
  return nudge?.kind === "due" || nudge?.kind === "receivable";
}

/** The hare says one thing the app has worked out, and where to act on it. */
export default function HareNudge({ nudge }: { nudge: SpokenNudge }) {
  const { t } = useTranslation();
  let text: string;
  if (nudge.kind === "due") {
    text = t(nudge.overdue ? "dashboard.nudge.overdue" : "dashboard.nudge.due", { label: nudge.label });
    if (nudge.more > 0) text = `${text} ${t("dashboard.nudge.more", { count: nudge.more })}`;
  } else {
    const amount = formatMoney(nudge.amount.minorUnits, nudge.amount.currency);
    const key = nudge.days < 0 ? "receivableLate" : nudge.days === 0 ? "receivableToday" : "receivableIn";
    text = t(`dashboard.nudge.${key}`, { party: nudge.party, amount, count: nudge.days });
  }
  return (
    <div className="flex items-start gap-3">
      <HareHead mood={nudge.kind === "due" ? "warn" : "tell"} />
      <div className="mt-2 flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 rounded-2xl rounded-tl-sm bg-attention-wash px-4 py-1 text-attention">
        <p className="min-w-0 break-words py-2 font-semibold">{text}</p>
        <Link to={nudge.kind === "due" ? nudge.href : "/debts"} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">{t("dashboard.nudge.view")}</Link>
      </div>
    </div>
  );
}
