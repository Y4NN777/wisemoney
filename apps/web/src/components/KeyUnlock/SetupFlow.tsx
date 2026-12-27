import { useMemo, useState } from "react";
import { Check, ChevronRight, Fingerprint } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MasterKey } from "../../crypto/envelope.ts";
import { enableWebAuthnUnlock, isDeviceUnlockReady, prepareRecoveryKey, type PreparedRecoveryKey } from "../../crypto/keyManagement.ts";
import { DEFAULT_BASE_CURRENCY, guessBaseCurrency } from "../../domain/currencyStore.ts";
import { currencyName } from "../../types/currencyNames.ts";
import { currencyOptions } from "../../types/currencyOptions.ts";
import { Button } from "../ui/button.tsx";
import { ChoiceButton } from "../ui/choice-button.tsx";
import { TextButton } from "./AuthFrame.tsx";
import PhraseSteps from "./PhraseSteps.tsx";
import RecoveryKeyCard from "./RecoveryKeyCard.tsx";
import SetupFrame from "./SetupFrame.tsx";

const LISTED_CURRENCIES = [DEFAULT_BASE_CURRENCY, "EUR", "USD"];

/** From "rescue" on, the space exists. */
type NewSpace = { masterKey: MasterKey; passphrase: string };
type Stage =
  | { name: "currency" }
  | { name: "phrase" }
  | { name: "recoveryKey"; space: NewSpace; prepared: PreparedRecoveryKey }
  | { name: "device"; space: NewSpace };

type SetupFlowProps = {
  onBack: () => void;
  /** Creates the space; rejects when it could not. */
  onCreate: (passphrase: string, currency: string) => Promise<MasterKey>;
  /** Opens the space that was created. */
  onReady: (masterKey: MasterKey) => Promise<void>;
};

/** Currency, private phrase, then two ways back in if it is forgotten: one thing per screen. */
export default function SetupFlow({ onBack, onCreate, onReady }: SetupFlowProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;

  const guessed = useMemo(() => guessBaseCurrency(typeof navigator === "undefined" ? [] : navigator.languages), []);
  const [currency, setCurrency] = useState(guessed);
  const [otherCurrency, setOtherCurrency] = useState(false);
  const [stage, setStage] = useState<Stage>({ name: "currency" });
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openSpace = async ({ masterKey }: NewSpace) => {
    setWorking(true);
    try {
      await onReady(masterKey);
    } catch {
      setError(t("keyUnlock.setup.errors.failed"));
      setWorking(false);
    }
  };

  const afterRecoveryKey = async (space: NewSpace) => {
    if (await isDeviceUnlockReady()) setStage({ name: "device", space });
    else await openSpace(space);
  };

  const create = async (passphrase: string) => {
    const space = { masterKey: await onCreate(passphrase, currency), passphrase };
    // The space is made: a recovery key that could not be prepared can still be made in Settings.
    const prepared = await prepareRecoveryKey(passphrase).catch(() => null);
    if (prepared == null) await afterRecoveryKey(space);
    else setStage({ name: "recoveryKey", space, prepared });
  };

  const useDevice = async (space: NewSpace) => {
    setError(null);
    setWorking(true);
    try {
      await enableWebAuthnUnlock(space.passphrase);
    } catch {
      setError(t("keyUnlock.setup.device.failed"));
      setWorking(false);
      return;
    }
    await openSpace(space);
  };

  if (stage.name === "currency") {
    const listed = [...new Set([guessed, ...LISTED_CURRENCIES])];
    return (
      <SetupFrame step={1} onBack={onBack} title={t("keyUnlock.setup.currency.title")} scene="currency" beat={currency}>
        <div role="group" aria-label={t("keyUnlock.setup.currency.title")} className="mb-5 grid gap-2">
          {listed.map((code) => (
            <ChoiceButton key={code} aria-pressed={!otherCurrency && currency === code} onClick={() => { setOtherCurrency(false); setCurrency(code); }}>
              <strong className="w-12">{code}</strong>
              <span className="min-w-0 flex-1 first-letter:uppercase">{currencyName(code, language)}</span>
              {!otherCurrency && currency === code && <Check className="h-5 w-5 text-ocean-primary" aria-hidden="true" />}
            </ChoiceButton>
          ))}
          {otherCurrency ? (
            <select
              autoFocus
              aria-label={t("keyUnlock.setup.currency.other")}
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              className="min-h-14 w-full rounded-[13px] border-2 border-input bg-card px-3 text-base"
            >
              {currencyOptions(language).map(({ code, name }) => <option key={code} value={code}>{name === code ? code : `${name} (${code})`}</option>)}
            </select>
          ) : (
            <ChoiceButton onClick={() => setOtherCurrency(true)}>
              <span className="flex-1">{t("keyUnlock.setup.currency.other")}</span>
              <ChevronRight className="h-5 w-5 text-ocean-primary" aria-hidden="true" />
            </ChoiceButton>
          )}
        </div>
        <Button type="button" variant="relief" size="lg" className="w-full" onClick={() => setStage({ name: "phrase" })}>
          {t("keyUnlock.setup.continue")}
        </Button>
      </SetupFrame>
    );
  }

  if (stage.name === "phrase") {
    return <PhraseSteps step={2} onBack={() => setStage({ name: "currency" })} onChosen={create} failedMessage={t("keyUnlock.setup.errors.failed")} />;
  }

  const { space } = stage;
  const errorLine = error != null && <p role="alert" className="mb-3 font-semibold text-destructive">{error}</p>;

  if (stage.name === "recoveryKey") {
    return (
      <SetupFrame key="recoveryKey" step={3} busy={working} title={t("recoveryKey.title")} why={t("recoveryKey.why")} scene="hideKey">
        {errorLine}
        <RecoveryKeyCard prepared={stage.prepared} onDone={() => void afterRecoveryKey(space)} onLater={() => void afterRecoveryKey(space)} />
      </SetupFrame>
    );
  }

  return (
    <SetupFrame key="device" step={3} busy={working} title={t("keyUnlock.setup.device.title")} why={t("keyUnlock.setup.device.why")} scene="device" state={error != null ? "wrong" : "calm"}>
      {errorLine}
      <Button type="button" variant="relief" size="lg" className="w-full" disabled={working} onClick={() => void useDevice(space)}>
        <Fingerprint className="h-5 w-5" aria-hidden="true" />{t("keyUnlock.setup.device.use")}
      </Button>
      <TextButton className="mt-3" disabled={working} onClick={() => void openSpace(space)}>{t("recoveryKey.later")}</TextButton>
    </SetupFrame>
  );
}
