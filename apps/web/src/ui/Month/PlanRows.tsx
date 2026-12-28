import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDown, CalendarDays, ChevronRight, Repeat2, Target, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { selectUpcomingCommitments, type UpcomingCommitment } from "@/analytics/dashboard.ts";
import IconTile from "@/components/IconTile.tsx";
import Meter from "@/components/Meter.tsx";
import { MORE_LINK } from "@/components/moreLink.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { categoryIcon } from "@/lib/categoryIcon.ts";
import { percentage } from "@/domain/moneyMath.ts";
import { formatMoney } from "@/money/money.ts";

/** From this share of a budget on, its row says it in colour: the same threshold as the alert. */
const NEARLY_USED = 70;
const SHOWN_COMMITMENTS = 5;
const BUDGET_LOOKS = {
  within: { fill: "bg-positive" },
  nearly: { fill: "bg-ochre", tone: "text-attention" },
  over: { fill: "bg-negative", tone: "text-negative" },
} as const;
export const SECTION_TITLE = "mb-1 text-[1.625rem] font-bold leading-tight tracking-tight";

function ProgressRow({ to, icon, name, percentage, fill, tone = "text-muted-foreground", children }: { to: "/budgets" | "/goals"; icon: LucideIcon; name: string; percentage: number; fill: string; tone?: string; children: ReactNode }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-4 rounded-md py-3 transition-colors hover:bg-accent/60">
        <IconTile large icon={icon} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3 text-[1.0625rem]"><b className="min-w-0 break-words font-semibold leading-tight">{name}</b><b className="tabular-nums">{Math.round(percentage)} %</b></span>
          <span className="my-1.5 block"><Meter percentage={percentage} fill={fill} size="h-3.5" /></span>
          <span className={`block break-words text-[0.9375rem] tabular-nums ${tone}`}>{children}</span>
        </span>
      </Link>
    </li>
  );
}

/** The budgets of the month and, while it runs, the goals. One nearly used up or gone over says so in its own row. */
export function BudgetsAndGoals({ snapshot, month, isCurrent }: { snapshot: FinancialStateSnapshot; month: string; isCurrent: boolean }) {
  const { t } = useTranslation();
  const budgets = snapshot.budgets.filter((budget) => !budget.isArchived && budget.periodMonth === month);
  const goals = isCurrent ? snapshot.goals.filter((goal) => !goal.isArchived && snapshot.goalProgress[goal.id] != null) : [];
  if (budgets.length + goals.length === 0) return null;
  return (
    <section aria-labelledby="month-plans">
      <h2 id="month-plans" className={SECTION_TITLE}>{t("month.budgetsAndGoals")}</h2>
      <ul>
        {budgets.map(({ id, name, categoryId, limit, spent }) => {
          const used = percentage(spent.minorUnits, limit.minorUnits);
          const left = limit.minorUnits - spent.minorUnits;
          const state = left < 0 ? "over" : used >= NEARLY_USED ? "nearly" : "within";
          return (
            <ProgressRow key={id} to="/budgets" name={name} percentage={used} icon={categoryIcon(snapshot.categories.find((category) => category.id === categoryId))} {...BUDGET_LOOKS[state]}>
              {t(`month.budget.${state}`, { amount: formatMoney({ minorUnits: Math.abs(left), currency: limit.currency }), limit: formatMoney(limit) })}
            </ProgressRow>
          );
        })}
        {goals.map((goal) => {
          const progress = snapshot.goalProgress[goal.id];
          return progress == null ? null : (
            <ProgressRow key={goal.id} to="/goals" icon={Target} name={goal.name} percentage={progress.percentage} fill="bg-positive">
              {t("month.goalSaved", { amount: formatMoney(progress.accumulated), target: formatMoney(progress.target) })}
            </ProgressRow>
          );
        })}
      </ul>
    </section>
  );
}

const ICONS: Record<UpcomingCommitment["kind"], LucideIcon> = { planned_expense: CalendarDays, recurring_expense: Repeat2, debt: CalendarDays, receivable: ArrowDown };
const PLACES = { planned_expense: "/planned-expenses", recurring_expense: "/recurring", debt: "/debts", receivable: "/debts" } as const;

/** What is to be paid, and what is to come back. */
export function Upcoming({ snapshot }: { snapshot: FinancialStateSnapshot }) {
  const { t, i18n } = useTranslation();
  const items = selectUpcomingCommitments(snapshot).slice(0, SHOWN_COMMITMENTS);
  if (items.length === 0) return null;
  const today = new Date(snapshot.asOfTimestamp).setHours(0, 0, 0, 0);
  const when = ({ kind, dueAt }: UpcomingCommitment): string => {
    const side = kind === "receivable" ? "owed" : "pay";
    if (dueAt == null) return t(`month.${side}.anytime`);
    const due = new Date(dueAt).setHours(0, 0, 0, 0);
    const date = new Date(dueAt).toLocaleDateString(i18n.resolvedLanguage ?? i18n.language, { month: "short", day: "numeric" });
    return t(`month.${side}.${due === today ? "today" : due < today ? "late" : "on"}`, { date });
  };
  return (
    <section aria-labelledby="month-upcoming">
      <h2 id="month-upcoming" className={SECTION_TITLE}>{t("dashboard.upcoming")}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <Link to={PLACES[item.kind]} className="flex min-h-18 items-center gap-4 rounded-md py-3 transition-colors hover:bg-accent/60">
              <IconTile large icon={ICONS[item.kind]} />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[1.0625rem] font-semibold leading-tight">{item.label}</span>
                <span className="block text-[0.9375rem] text-muted-foreground">{when(item)}</span>
              </span>
              <span className="max-w-[50%] break-words text-right font-bold tabular-nums">{formatMoney(item.amount)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/planning" className={MORE_LINK}>{t("month.openPlan")}<ChevronRight className="h-5 w-5" aria-hidden="true" /></Link>
    </section>
  );
}
