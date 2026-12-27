import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import AuthFrame, { TextButton } from "./AuthFrame.tsx";

/** Long enough to swallow the second click of a double click, too short to be noticed. */
const ARMING_MS = 700;

type ForgotPhraseProps = {
  onBack: () => void;
  onRetry: () => void;
  /** Erases the space on this device; rejects when it could not. */
  onErase: () => Promise<void>;
};

/** Nobody can recover a phrase: try again, or erase what is on this device and start over. */
export default function ForgotPhrase({ onBack, onRetry, onErase }: ForgotPhraseProps) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [failed, setFailed] = useState(false);

  const askedAt = useRef(0);

  const erase = async () => {
    if (performance.now() - askedAt.current < ARMING_MS) return;
    setFailed(false);
    setErasing(true);
    try {
      await onErase();
    } catch {
      setFailed(true);
      setErasing(false);
    }
  };

  if (!confirming) {
    return (
      <AuthFrame label={t("keyUnlock.forgot.title")} title={t("keyUnlock.forgot.title")} why={t("keyUnlock.forgot.why")} mood="kind" onBack={onBack}>
        <Button type="button" variant="relief" size="lg" className="w-full" onClick={onRetry}>{t("keyUnlock.forgot.retry")}</Button>
        <TextButton className="mt-3" onClick={() => { askedAt.current = performance.now(); setConfirming(true); }}>{t("keyUnlock.forgot.startOver")}</TextButton>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame label={t("keyUnlock.forgot.confirmTitle")} title={t("keyUnlock.forgot.confirmTitle")} why={t("keyUnlock.forgot.confirmWhy")} mood="warn" onBack={onBack}>
      {failed && <p role="alert" className="mb-3 font-semibold text-destructive">{t("keyUnlock.forgot.failed")}</p>}
      <Button type="button" variant="destructive" size="lg" className="w-full rounded-xl font-semibold" disabled={erasing} aria-busy={erasing} onClick={() => void erase()}>{t("keyUnlock.forgot.erase")}</Button>
      <TextButton className="mt-3" disabled={erasing} onClick={onRetry}>{t("keyUnlock.forgot.keep")}</TextButton>
    </AuthFrame>
  );
}
