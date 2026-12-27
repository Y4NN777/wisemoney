import { useState, type FormEvent } from "react";
import type { MasterKey } from "@/crypto/envelope.ts";
import { readOpening } from "@/vault/readOpening.ts";
import { recordPassphraseUnlock } from "@/vault/deviceUnlockOffer.ts";
import { Button } from "@/components/ui/button.tsx";
import { Label } from "@/components/ui/label.tsx";
import AuthFrame, { TextButton } from "./AuthFrame.tsx";
import PassphraseInput from "./PassphraseInput.tsx";
import { useTranslation } from "react-i18next";

type PassphraseUnlockProps = {
  /** The recovery key of this space was given instead of the phrase. */
  onRecoveryKey: (code: string) => void;
  onBack: () => void;
  onForgot: () => void;
  onUnlock: (masterKey: MasterKey) => Promise<void>;
  error: string | null;
  setError: (e: string | null) => void;
};

export function PassphraseUnlock({ onRecoveryKey, onBack, onForgot, onUnlock, error, setError }: PassphraseUnlockProps) {
  const { t } = useTranslation();
  const [passphrase, setPassphrase] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (passphrase.length === 0) {
      setError(t("keyUnlock.unlock.errors.passphraseRequired"));
      return;
    }
    setSubmitting(true);
    void (async () => {
      try {
        const opening = await readOpening(passphrase);
        if (opening.kind === "open") {
          recordPassphraseUnlock();
          await onUnlock(opening.masterKey);
        } else if (opening.kind === "recoveryKey") onRecoveryKey(passphrase);
        else setError(t(opening.kind === "otherRecoveryKey" ? "keyUnlock.unlock.errors.otherRecoveryKey" : "keyUnlock.unlock.errors.incorrectPassphrase"));
      } catch {
        setError(t("keyUnlock.unlock.errors.unlockFailed"));
      } finally {
        setSubmitting(false);
      }
    })();
  };

  return (
    <AuthFrame label={t("keyUnlock.unlock.aria")} title={t("keyUnlock.unlock.title")} state={error != null ? "wrong" : "calm"} onBack={onBack}>
      <form onSubmit={handleSubmit} noValidate>
        <Label htmlFor="unlock-passphrase">{t("keyUnlock.unlock.passphrase")}</Label>
        <div className="mb-4 mt-2">
          <PassphraseInput
            id="unlock-passphrase"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            required
            autoFocus
            autoComplete="current-password"
            aria-invalid={error != null}
            aria-describedby={error != null ? "unlock-error" : undefined}
          />
        </div>
        {error != null && <p id="unlock-error" role="alert" className="mb-3 font-semibold text-destructive">{error}</p>}
        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting ? t("keyUnlock.unlock.unlocking") : t("keyUnlock.unlock.unlock")}
        </Button>
      </form>
      <TextButton className="mt-3" disabled={submitting} onClick={onForgot}>{t("keyUnlock.forgot.title")}</TextButton>
    </AuthFrame>
  );
}
