import { useMemo, useState, type ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { selectDashboardAlerts, type DashboardAlert } from "@/analytics/dashboard.ts";
import { hasWebAuthnUnlock, isWebAuthnAvailable } from "@/crypto/keyManagement.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { hideTipToday, isTipHidden, loadTips, nextTip, openingTip } from "@/literacy/tips.ts";
import HareHead from "@/mascot/HareHead.tsx";
import type { HareMood } from "@/mascot/hareRig.ts";
import { formatMoney } from "@/money/money.ts";
import { dismissDeviceUnlockOffer, shouldOfferDeviceUnlock } from "@/vault/deviceUnlockOffer.ts";
import { DEVICE_UNLOCK_QUERY_KEY } from "@/vault/deviceUnlockQuery.ts";
import { dismissAlert, loadAttentionStates, restoreAlert, selectVisibleAlerts } from "./attentionStore.ts";
import { homeNudge } from "./homeNudge.ts";
import { selectWiseMessage, type WiseMessage } from "./wiseMessage.ts";

type Translate = ReturnType<typeof useTranslation>["t"];
type Words = { text: string; source?: string; action: string; link: Pick<LinkProps, "to" | "search">; mood: HareMood; urgent?: boolean; onHide?: () => void; onNext?: () => void };

/** The tip on screen, kept until the space is locked: coming back to Home does not change it. */
const SHOWN_TIP_KEY = ["shown-tip"];

function alertWords(alert: DashboardAlert, snapshot: FinancialStateSnapshot, t: Translate): Pick<Words, "text" | "action" | "link"> {
  if (alert.kind === "missing_fx") {
    return {
      text: t("dashboard.missingFxBody", { currencies: snapshot.missingFxCurrencies.join(", "), baseCurrency: snapshot.baseCurrency }),
      action: t("dashboard.nudge.view"),
      link: { to: "/settings", search: { panel: "money" } },
    };
  }
  if (alert.kind === "budget_threshold") {
    const name = snapshot.budgets.find((budget) => budget.id === alert.entityId)?.name ?? t("common.unknown");
    const percentage = Math.round(snapshot.budgetProgress[alert.entityId]?.percentage ?? alert.threshold ?? 0);
    return { text: t(percentage > 100 ? "dashboard.wise.budgetOver" : "dashboard.wise.budget", { name, percentage }), action: t("dashboard.wise.viewBudget"), link: { to: "/budgets" } };
  }
  return {
    text: t("dashboard.negativeCashFlowBody", { amount: formatMoney({ ...snapshot.netCashFlow, minorUnits: Math.abs(snapshot.netCashFlow.minorUnits) }) }),
    action: t("dashboard.nudge.view"),
    link: { to: "/operations" },
  };
}

type WiseSaysProps = {
  /** Today's state: Wise speaks of now, whatever month is read below. */
  snapshot: FinancialStateSnapshot;
  /** Changes when an alert is put away, or brought back. */
  attentionRevision: number;
  onAttentionChange: () => void;
};

/** Wise says one thing it worked out on the device, and where to act on it. Touching its head opens WiseLearn. */
export default function WiseSays({ snapshot, attentionRevision, onAttentionChange }: WiseSaysProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.toLowerCase().startsWith("fr") ? "fr" : "en";
  const queryClient = useQueryClient();
  const [tipHidden, setTipHidden] = useState(() => isTipHidden(new Date()));
  const [offerDismissed, setOfferDismissed] = useState(false);
  const deviceUnlockQuery = useQuery({ queryKey: DEVICE_UNLOCK_QUERY_KEY, queryFn: hasWebAuthnUnlock });
  const alerts = useMemo(() => selectVisibleAlerts(selectDashboardAlerts(snapshot), loadAttentionStates()), [attentionRevision, snapshot]);
  const message = selectWiseMessage({
    nudge: homeNudge(snapshot, Date.now()),
    alerts,
    offerDeviceUnlock: offerDismissed || deviceUnlockQuery.isError ? false
      : deviceUnlockQuery.data == null ? null
        : shouldOfferDeviceUnlock({ webAuthnAvailable: isWebAuthnAvailable(), hasDeviceUnlock: deviceUnlockQuery.data }),
    tipHidden,
  });

  const saysTip = message?.kind === "tip";
  // The tips ship with the app: they are read offline too.
  const tipsQuery = useQuery({ queryKey: ["tips", locale], queryFn: () => loadTips(locale), enabled: saysTip, staleTime: Infinity, networkMode: "always" });
  const tips = tipsQuery.data;
  const shownTipQuery = useQuery({
    queryKey: SHOWN_TIP_KEY, queryFn: () => openingTip(tips ?? [], snapshot, new Date()), enabled: saysTip && tips != null,
    staleTime: Infinity, gcTime: Infinity, networkMode: "always",
  });

  const wordsOf = (said: WiseMessage): Words | null => {
    switch (said.kind) {
      case "due": {
        const text = t(said.overdue ? "dashboard.nudge.overdue" : "dashboard.nudge.due", { label: said.label });
        return {
          text: said.more > 0 ? `${text} ${t("dashboard.nudge.more", { count: said.more })}` : text,
          action: t("dashboard.nudge.view"), link: { to: said.href }, mood: "warn", urgent: true,
        };
      }
      case "receivable": {
        const key = said.days < 0 ? "receivableLate" : said.days === 0 ? "receivableToday" : "receivableIn";
        return { text: t(`dashboard.nudge.${key}`, { party: said.party, amount: formatMoney(said.amount), count: said.days }), action: t("dashboard.nudge.view"), link: { to: "/debts" }, mood: "tell", urgent: true };
      }
      case "alert": {
        const { id } = said.alert;
        return {
          ...alertWords(said.alert, snapshot, t), mood: "warn", urgent: true,
          onHide: () => {
            dismissAlert(id);
            onAttentionChange();
            toast.success(t("dashboard.attention.dismissed"), { action: { label: t("common.undo"), onClick: () => { restoreAlert(id); onAttentionChange(); } } });
          },
        };
      }
      case "deviceUnlock":
        return {
          text: t("dashboard.wise.deviceUnlock"), action: t("dashboard.wise.turnOn"), link: { to: "/settings", search: { panel: "security" } }, mood: "tell",
          onHide: () => { dismissDeviceUnlockOffer(); setOfferDismissed(true); },
        };
      case "tip": {
        const tip = tips?.[shownTipQuery.data ?? -1];
        if (tips == null || tip == null) return null;
        return {
          text: tip.text, source: t("dashboard.tip.source", { source: tip.publisher }), action: t("dashboard.tip.more"), link: { to: "/learn", search: { tip: tip.lesson } }, mood: "think",
          onNext: () => { queryClient.setQueryData(SHOWN_TIP_KEY, nextTip(tips)); },
          onHide: () => { hideTipToday(new Date()); setTipHidden(true); },
        };
      }
      case "ask":
        return { text: t("dashboard.wise.ask"), action: t("dashboard.wise.askAction"), link: { to: "/learn" }, mood: "tell" };
    }
  };
  const words = message == null ? null : wordsOf(message);

  return (
    <section aria-label="Wise" className="flex items-start gap-3.5">
      <WiseLearnHead>
        <HareHead mood={words?.mood ?? "rest"} />
      </WiseLearnHead>
      {words != null && (
        <div className={`flex min-w-0 flex-1 items-start rounded-2xl rounded-tl-sm pl-4 ${words.urgent === true ? "bg-attention-wash text-attention" : "border-2 border-border bg-card"} ${words.onHide == null ? "pr-4" : ""}`}>
          <div className="min-w-0 flex-1 pt-3.5">
            <p aria-live={words.onNext == null ? undefined : "polite"} className="break-words text-[1.0625rem] font-semibold leading-snug">{words.text}</p>
            {words.source != null && <p className="mt-1 text-sm text-muted-foreground">{words.source}</p>}
            <div className={`flex flex-wrap gap-x-5 ${words.onHide == null ? "" : "-mr-9"}`}>
              <Link {...words.link} className={`inline-flex min-h-11 items-center font-semibold underline underline-offset-4 ${words.urgent === true ? "" : "text-ocean-dark"}`}>{words.action}</Link>
              {words.onNext != null && <button type="button" onClick={words.onNext} className="inline-flex min-h-11 items-center font-semibold text-ocean-dark underline underline-offset-4">{t("dashboard.tip.another")}</button>}
            </div>
          </div>
          {words.onHide != null && (
            <button type="button" onClick={words.onHide} aria-label={t(message?.kind === "tip" ? "dashboard.tip.hide" : "dashboard.attention.dismiss")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Wise's head, named, so WiseLearn is always one touch away. */
export function WiseLearnHead({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Link to="/learn" className="flex shrink-0 flex-col items-center gap-1 rounded-md text-sm font-semibold text-ocean-dark">
      {children}
      {t("learnCard.title")}
    </Link>
  );
}
