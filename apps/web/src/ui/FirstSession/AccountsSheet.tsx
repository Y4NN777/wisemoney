import { useState, type FormEvent } from "react";
import { Banknote, Check, Landmark, Plus, Smartphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import BottomSheet from "@/components/BottomSheet.tsx";
import { Button } from "@/components/ui/button.tsx";
import { ChoiceButton } from "@/components/ui/choice-button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { actionFailureMessage } from "@/lib/actionFailure.ts";
import { currencyLabel, parseMajorUnits } from "@/money/money.ts";
import { useSaveStartingAccounts } from "@/firstSession/useFirstSession.ts";
import { STARTING_ACCOUNT_TYPES, type StartingAccountType } from "@/firstSession/startingAccounts.ts";

const ICONS = { cash: Banknote, mobile_money: Smartphone, checking: Landmark } as const;

type AccountsSheetProps = {
  open: boolean;
  onClose: () => void;
  focusAfter: () => HTMLElement | null;
  currency: string;
  defaultAccountNames: readonly string[];
};

/** Where is your money? Tap each place, and say how much if you know. */
export default function AccountsSheet({ open, onClose, focusAfter, currency, defaultAccountNames }: AccountsSheetProps) {
  const { t } = useTranslation();
  const save = useSaveStartingAccounts();
  const [picked, setPicked] = useState<ReadonlySet<StartingAccountType>>(new Set(["cash"]));
  const [amounts, setAmounts] = useState<Partial<Record<StartingAccountType, string>>>({});
  const [error, setError] = useState<string | null>(null);

  const toggle = (type: StartingAccountType) => {
    setError(null);
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(type)) next.add(type);
      return next;
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    if (picked.size === 0) { setError(t("firstSession.accounts.noneChosen")); return; }
    const chosen = STARTING_ACCOUNT_TYPES.filter((type) => picked.has(type)).map((type) => {
      const typed = amounts[type]?.trim() ?? "";
      return { type, name: t(`firstSession.accounts.${type}`), typed, minorUnits: typed === "" ? null : parseMajorUnits(typed, currency) };
    });
    if (chosen.some(({ typed, minorUnits }) => typed !== "" && minorUnits == null)) { setError(t("firstSession.amountInvalid")); return; }
    setError(null);
    save.mutate({ chosen: chosen.map(({ type, name, minorUnits }) => ({ type, name, minorUnits })), defaultAccountNames }, {
      onSuccess: onClose,
      onError: (failure) => setError(actionFailureMessage(t, failure, "firstSession.saveFailed")),
    });
  };

  return (
    <BottomSheet open={open} title={t("firstSession.accounts.ask")} onClose={onClose} focusAfter={focusAfter}>
      <form onSubmit={submit} noValidate>
        <ul className="grid gap-2">
          {STARTING_ACCOUNT_TYPES.map((type) => {
            const Icon = ICONS[type];
            const on = picked.has(type);
            const name = t(`firstSession.accounts.${type}`);
            return (
              <li key={type}>
                <ChoiceButton aria-pressed={on} onClick={() => toggle(type)}>
                  <Icon className="h-5 w-5 shrink-0 text-ocean-primary" aria-hidden="true" />
                  <span className="flex-1">{name}</span>
                  {on ? <Check className="h-5 w-5 text-ocean-primary" aria-hidden="true" /> : <Plus className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
                </ChoiceButton>
                {on && (
                  <div className="relative my-2">
                    <Input
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={t("firstSession.accounts.amountIn", { name })}
                      placeholder={t("firstSession.accounts.amount")}
                      value={amounts[type] ?? ""}
                      onChange={(event) => setAmounts((current) => ({ ...current, [type]: event.target.value }))}
                      className="h-12 rounded-xl pr-20 text-base tabular-nums"
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">{currencyLabel(currency)}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {error != null && <p role="alert" className="mt-2 font-semibold text-destructive">{error}</p>}
        <Button type="submit" size="lg" className="mb-1 mt-4 w-full" disabled={save.isPending}>{t("firstSession.save")}</Button>
      </form>
    </BottomSheet>
  );
}
