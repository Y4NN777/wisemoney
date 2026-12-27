import { Link } from "@tanstack/react-router";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "../../types/money.ts";
import type { PlanRow, PlanSection as PlanSectionModel } from "./planSections.ts";

/**
 * One Plan section: a header row that is also the link into the full page (its accessible
 * name is "<label> <status>"), and, when the section has anything, its first rows.
 * The label is deliberately not a heading: the sub-pages own the page headings.
 */
export default function PlanSection({
  section,
  label,
  status,
  icon: Icon,
}: {
  section: PlanSectionModel;
  label: string;
  status: string;
  icon: LucideIcon;
}) {
  const { t, i18n } = useTranslation();
  const labelId = `plan-${section.id}-label`;
  const formatDue = (timestamp: number) => new Date(timestamp).toLocaleDateString(i18n.language, { month: "short", day: "numeric" });
  const rowMeta = (row: PlanRow): string => {
    const parts: string[] = [];
    if (row.detailKey != null) parts.push(t(row.detailKey));
    if (row.dueAt != null) parts.push(formatDue(row.dueAt));
    return parts.join(" · ");
  };
  return (
    <section aria-labelledby={labelId} className="overflow-hidden rounded-lg border border-border bg-card">
      <Link to={section.to} className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-attention-wash text-attention">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span id={labelId} className="block font-semibold">{label}</span>
          <span className="block text-sm text-muted-foreground">{status}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
      {section.count > 0 && (
        <div className="border-t border-border">
          <ul className="divide-y divide-border">
            {section.rows.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate">{row.label}</span>
                  {rowMeta(row) !== "" && <span className="block text-sm text-muted-foreground">{rowMeta(row)}</span>}
                </span>
                {row.amount != null && (
                  <span className="shrink-0 text-right text-sm font-semibold tabular-nums">
                    {formatMoney(row.amount)}
                    {row.secondary != null && <span className="block font-normal text-muted-foreground">/ {formatMoney(row.secondary)}</span>}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {section.count > section.rows.length && (
            <Link to={section.to} className="flex min-h-11 items-center border-t border-border px-4 text-sm font-semibold text-ocean-dark">
              {t("planning.section.seeAll", { count: section.count })}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
