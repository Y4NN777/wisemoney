import { useState } from "react";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PreparedRecoveryKey } from "../../crypto/keyManagement.ts";
import CopyButton from "../CopyButton.tsx";
import { Button } from "../ui/button.tsx";
import { TextButton } from "./AuthFrame.tsx";

type RecoveryKeyCardProps = {
  prepared: PreparedRecoveryKey;
  /** The key is kept and in force. */
  onDone: () => void;
  /** Leaves without this key; the one before, if any, keeps working. */
  onLater: () => void;
};

/** Shows a recovery key and puts it in force as soon as it is taken: copied, downloaded or written down. */
export default function RecoveryKeyCard({ prepared, onDone, onLater }: RecoveryKeyCardProps) {
  const { t } = useTranslation();
  const [kept, setKept] = useState(false);
  const [failed, setFailed] = useState(false);

  const keep = async (): Promise<boolean> => {
    if (kept) return true;
    try {
      await prepared.save();
      setKept(true);
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };

  const download = async () => {
    if (!(await keep())) return;
    const url = URL.createObjectURL(new Blob([t("recoveryKey.file", { code: prepared.code })], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = t("recoveryKey.fileName");
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="woven-foot mb-4 overflow-hidden rounded-[18px] bg-(--indigo) px-5 pb-4 pt-6 text-white">
        <p aria-label={t("recoveryKey.title")} className="mb-2 font-mono text-lg font-bold leading-relaxed tracking-wide [overflow-wrap:anywhere]">{prepared.code}</p>
        <CopyButton text={prepared.code} label={t("recoveryKey.copy")} onCopied={() => void keep()} />
      </div>
      {failed && <p role="alert" className="mb-3 font-semibold text-destructive">{t("recoveryKey.failed")}</p>}
      {kept ? (
        <>
          <Button type="button" variant="relief" size="lg" className="w-full" onClick={onDone}>{t("keyUnlock.setup.continue")}</Button>
          <TextButton className="mt-3" onClick={() => void download()}><Download className="h-4 w-4" aria-hidden="true" />{t("recoveryKey.download")}</TextButton>
        </>
      ) : (
        <>
          <Button type="button" variant="relief" size="lg" className="w-full" onClick={() => void download()}><Download className="h-4 w-4" aria-hidden="true" />{t("recoveryKey.download")}</Button>
          <p className="mt-3 text-sm text-muted-foreground">{t("recoveryKey.active")}</p>
          <div className="mt-1 flex flex-wrap justify-between gap-x-4">
            <TextButton onClick={() => void keep().then((done) => { if (done) onDone(); })}>{t("recoveryKey.noted")}</TextButton>
            <TextButton onClick={onLater}>{t("recoveryKey.later")}</TextButton>
          </div>
        </>
      )}
    </div>
  );
}
