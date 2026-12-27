import { useState } from "react";
import { unwrapMasterKeyWithWebAuthn } from "@/crypto/keyManagement.ts";
import type { MasterKey } from "@/crypto/envelope.ts";
import { db } from "@/db/schema.ts";
import { LockOpen } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import AuthFrame, { TextButton } from "./AuthFrame.tsx";
import { useTranslation } from "react-i18next";

type WebAuthnUnlockProps = {
  onBack: () => void;
  onUsePassphrase: () => void;
  onUnlock: (masterKey: MasterKey) => Promise<void>;
  error: string | null;
  setError: (e: string | null) => void;
};

export function WebAuthnUnlock({ onBack, onUsePassphrase, onUnlock, error, setError }: WebAuthnUnlockProps) {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);

  const handleUnlock = () => {
    setError(null);
    setSubmitting(true);
    void (async () => {
      try {
        const meta = await db.keyMeta.get("primary");
        if (
          meta == null ||
          meta.webAuthnHandle == null ||
          meta.wrappedKey == null ||
          meta.wrappedIv == null
        ) {
          setError(t("keyUnlock.unlock.webauthnErrors.notConfigured"));
          setSubmitting(false);
          return;
        }
        const mk = await unwrapMasterKeyWithWebAuthn(
          meta.webAuthnHandle,
          meta.wrappedKey,
          meta.wrappedIv,
        );
        await onUnlock(mk);
      } catch {
        setError(t("keyUnlock.unlock.webauthnErrors.failed"));
      } finally {
        setSubmitting(false);
      }
    })();
  };

  return (
    <AuthFrame label={t("keyUnlock.unlock.aria")} title={t("keyUnlock.unlock.title")} why={t("keyUnlock.unlock.deviceUnlockHint")} state={error != null ? "wrong" : "calm"} onBack={onBack}>
      {error != null && <p role="alert" className="mb-3 font-semibold text-destructive">{error}</p>}
      <Button type="button" size="lg" onClick={handleUnlock} disabled={submitting} className="w-full">
        <LockOpen className="h-4 w-4" />
        {submitting ? t("keyUnlock.unlock.webauthnAuthenticating") : t("keyUnlock.unlock.unlock")}
      </Button>
      <TextButton className="mt-3" onClick={onUsePassphrase}>{t("keyUnlock.unlock.usePassphrase")}</TextButton>
    </AuthFrame>
  );
}
