import { useTranslation } from "react-i18next";
import { type QuickItem } from "@/capture/quickEntry.ts";
import type { Direction } from "./captureContext.ts";

type QuickUnderstoodProps = {
  id: string;
  listening: boolean;
  items: readonly QuickItem[];
  /** The direction that will be recorded: said in the line, or chosen with the buttons. */
  direction: Direction;
  /** The account the movement goes to, named when there is a choice (audit: it was chosen silently). */
  accountName: string | null;
  savedFromLine: number;
  formatAmount: (major: string) => string;
  onUseUnitPrice: (unitPrice: string) => void;
};

/**
 * What the quick line understood, before anything is saved: "2 000 F CFA · Dépense · « taxi »".
 * A doubtful reading says so; a unit price can be counted instead of the total; further purchases
 * of the same line are listed and come next (W1 plan, step 2).
 */
export function QuickUnderstood({ id, listening, items, direction, accountName, savedFromLine, formatAmount, onUseUnitPrice }: QuickUnderstoodProps) {
  const { t } = useTranslation();
  const [first, ...rest] = items;
  let body: React.ReactNode;
  if (listening) {
    body = `${t("voice.listening")} ${t("voice.onDevice")}`;
  } else if (first == null) {
    body = null;
  } else if (first.amount == null) {
    body = t("capture.quick.noAmount");
  } else {
    const amount = first.reading?.how === "quantity"
      ? t("capture.quick.quantity", { quantity: first.reading.quantity, unitPrice: formatAmount(String(first.reading.unitPrice)), total: formatAmount(first.amount) })
      : formatAmount(first.amount);
    const parts = [amount];
    parts.push(t(`capture.transaction.${direction}`));
    if (first.note.length > 0) parts.push(t("capture.quick.noteQuoted", { note: first.note }));
    if (accountName != null) parts.push(accountName);
    const unitPrice = first.reading?.how === "quantity" ? first.alternatives[0] : undefined;
    body = (
      <>
        <span className={first.confidence === "check" ? "font-medium text-attention" : "font-medium text-foreground"}>
          {first.confidence === "check" ? `${t("capture.quick.check")} ` : ""}{parts.join(" · ")}
        </span>
        {unitPrice != null && (
          <button type="button" className="ml-2 font-medium text-primary underline underline-offset-2" onClick={() => onUseUnitPrice(unitPrice)}>
            {t("capture.quick.useUnitPrice", { amount: formatAmount(unitPrice) })}
          </button>
        )}
        {rest.length > 0 && (
          <span className="mt-0.5 block">
            {t("capture.quick.next", { list: rest.map((item) => [item.note, item.amount == null ? "" : formatAmount(item.amount)].filter(Boolean).join(" ")).join(", ") })}
          </span>
        )}
        {savedFromLine > 0 && <span className="mt-0.5 block">{t("capture.quick.savedFromLine", { count: savedFromLine })}</span>}
      </>
    );
  }
  return <p id={id} className="text-xs text-muted-foreground" aria-live="polite">{body}</p>;
}
