import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { FinancialStateSnapshot } from "../../domain/financialState.ts";
import { hideTipToday, isTipHidden, TIP_PUBLISHERS, tipOfTheDay } from "../../literacy/tips.ts";
import HareHead from "../../mascot/HareHead.tsx";

/** One short tip a day in the hare's thought bubble, for the days when no payment needs its voice. */
export default function HareTip({ snapshot }: { snapshot: FinancialStateSnapshot }) {
  const { t, i18n } = useTranslation();
  const [hidden, setHidden] = useState(() => isTipHidden(new Date()));
  if (hidden) return null;
  const locale = i18n.language.toLowerCase().startsWith("fr") ? "fr" : "en";
  const tip = tipOfTheDay(snapshot, new Date());
  return (
    <section aria-label={t("dashboard.tip.label")} className="flex items-start gap-2">
      <HareHead size="bust" outfit="learn" mood="think" />
      <span aria-hidden="true" className="mt-8 flex shrink-0 items-end gap-1">
        <span className="h-1.5 w-1.5 rounded-full bg-ocean-primary/40" />
        <span className="mb-1 h-2.5 w-2.5 rounded-full bg-ocean-primary/40" />
      </span>
      <div className="flex min-w-0 flex-1 items-start rounded-3xl border border-border bg-card pl-4">
        <div className="min-w-0 flex-1 pt-3">
          <p className="break-words font-semibold">{tip.text[locale]}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("dashboard.tip.source", { source: TIP_PUBLISHERS[tip.source][locale] })}</p>
          <Link to="/learn" search={{ tip: tip.id }} className="inline-flex min-h-11 items-center text-sm font-semibold text-ocean-primary underline underline-offset-4">{t("dashboard.tip.more")}</Link>
        </div>
        <button type="button" onClick={() => { hideTipToday(new Date()); setHidden(true); }} aria-label={t("dashboard.tip.hide")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
