import { useState, useRef, type FormEvent } from "react";
import { setupMasterKey } from "@/crypto/keyManagement.ts";
import type { MasterKey } from "@/crypto/envelope.ts";
import { db } from "@/db/schema.ts";
import { importJSON } from "@/exportImport/index.ts";
import { isPhraseStrongEnough, tidyPhrase } from "@/vault/privatePhrase.ts";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import AuthFrame, { TextButton } from "./AuthFrame.tsx";
import PassphraseInput from "./PassphraseInput.tsx";
import { useTranslation } from "react-i18next";

type RestoreWorkspaceProps = {
  onBack: () => void;
  onCreateNew: () => void;
  onReady: (masterKey: MasterKey) => Promise<void>;
  /** Goes to unlock when a space is there: restored but not opened, or made in another tab. */
  onExisting: () => Promise<boolean>;
  error: string | null;
  setError: (e: string | null) => void;
};

export function RestoreWorkspace({ onBack, onCreateNew, onReady, onExisting, error, setError }: RestoreWorkspaceProps) {
  const { t } = useTranslation();
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [exportPassphrase, setExportPassphrase] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const file = fileInputRef.current?.files?.[0];
    if (file == null) {
      setError(t("keyUnlock.restore.errors.fileRequired"));
      return;
    }
    if (passphrase.length === 0) {
      setError(t("keyUnlock.restore.errors.passphraseRequired"));
      return;
    }
    if (!isPhraseStrongEnough(passphrase)) {
      setError(t("keyUnlock.setup.own.weak"));
      return;
    }
    if (tidyPhrase(passphrase) !== tidyPhrase(confirmPassphrase)) {
      setError(t("keyUnlock.login.errors.passwordsMismatch"));
      return;
    }

    setSubmitting(true);
    void (async () => {
      try {
        const mk = await setupMasterKey(tidyPhrase(passphrase));
        try {
          await importJSON(file, mk, exportPassphrase.trim().length > 0 ? exportPassphrase.trim() : undefined);
        } catch (importError) {
          await db.keyMeta.delete("primary");
          throw importError;
        }
        await onReady(mk);
      } catch {
        if (!(await onExisting().catch(() => false))) setError(t("keyUnlock.restore.errors.failed"));
      } finally {
        setSubmitting(false);
      }
    })();
  };

  return (
    <AuthFrame label={t("keyUnlock.restore.aria")} title={t("keyUnlock.restore.title")} why={t("keyUnlock.restore.why")} scene="restore" state={error != null ? "wrong" : "calm"} onBack={onBack}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="restore-file">{t("keyUnlock.restore.fileLabel")}</Label>
          <Input id="restore-file" ref={fileInputRef} type="file" accept=".json,.wmexport" className="h-12 py-2.5" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="restore-export-passphrase">{t("keyUnlock.restore.exportPassphrase")}</Label>
          <PassphraseInput id="restore-export-passphrase" value={exportPassphrase} onChange={(e) => setExportPassphrase(e.target.value)} autoComplete="off" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="restore-passphrase">{t("keyUnlock.restore.passphrase")}</Label>
          <PassphraseInput id="restore-passphrase" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoComplete="new-password" aria-describedby="restore-passphrase-hint" required />
          <p id="restore-passphrase-hint" className="text-sm text-muted-foreground">{t("keyUnlock.setup.own.why")}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="restore-confirm-passphrase">{t("keyUnlock.restore.confirmPassphrase")}</Label>
          <PassphraseInput id="restore-confirm-passphrase" value={confirmPassphrase} onChange={(e) => setConfirmPassphrase(e.target.value)} autoComplete="new-password" required />
        </div>
        {error != null && <p role="alert" className="font-semibold text-destructive">{error}</p>}
        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting ? t("keyUnlock.restore.restoring") : t("keyUnlock.restore.restore")}
        </Button>
      </form>
      <TextButton className="mt-3" disabled={submitting} onClick={onCreateNew}>{t("keyUnlock.restore.createNew")}</TextButton>
    </AuthFrame>
  );
}
