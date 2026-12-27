import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Fingerprint, KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MasterKey } from "../../crypto/envelope.ts";
import { changePassphrase, hasRecoveryKey, hasWebAuthnUnlock, recoveryKeyOpens, type KeySource } from "../../crypto/keyManagement.ts";
import { findRecoveryCode } from "../../crypto/recoveryCode.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { Label } from "../ui/label.tsx";
import AuthFrame, { TextButton } from "./AuthFrame.tsx";
import PhraseSteps from "./PhraseSteps.tsx";

/** Long enough to swallow the second click of a double click, too short to be noticed. */
const ARMING_MS = 700;

type Stage =
  | { name: "ways" }
  | { name: "recoveryKey" }
  | { name: "newPhrase"; source: KeySource }
  | { name: "erase" };

type ForgotPhraseProps = {
  /** A recovery key already shown to open this space: only the new phrase is left to choose. */
  recoveryCode?: string | undefined;
  onBack: () => void;
  onRetry: () => void;
  /** Opens the space once a new phrase is in place. */
  onUnlock: (masterKey: MasterKey) => Promise<void>;
  /** The new phrase is in place but the space did not open: only opening is left to do. */
  onChangedOnly: () => void;
  /** Erases the space on this device; rejects when it could not. */
  onErase: () => Promise<void>;
};

/** The ways back in that exist on this device, then a new phrase; erasing stays the last resort. */
export default function ForgotPhrase({ recoveryCode, onBack, onRetry, onUnlock, onChangedOnly, onErase }: ForgotPhraseProps) {
  const { t } = useTranslation();
  const [stage, setStage] = useState<Stage>(recoveryCode == null ? { name: "ways" } : { name: "newPhrase", source: { kind: "recoveryKey", code: recoveryCode } });
  const [ways, setWays] = useState<{ device: boolean; recoveryKey: boolean } | "unreadable" | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const askedAt = useRef(0);

  useEffect(() => {
    let active = true;
    void Promise.all([hasWebAuthnUnlock(), hasRecoveryKey()])
      .then(([device, recoveryKey]) => { if (active) setWays({ device, recoveryKey }); })
      .catch(() => { if (active) setWays("unreadable"); });
    return () => { active = false; };
  }, []);

  const go = (next: Stage) => { setFailed(false); setStage(next); };

  const checkCode = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setFailed(false);
    setBusy(true);
    try {
      if (await recoveryKeyOpens(code)) go({ name: "newPhrase", source: { kind: "recoveryKey", code } });
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file == null) return;
    const found = await findRecoveryCode(await file.text().catch(() => ""));
    setFailed(found == null);
    if (found != null) setCode(found);
  };

  const putInPlace = async (source: KeySource, passphrase: string) => {
    const masterKey = await changePassphrase(source, passphrase);
    if (masterKey == null) throw new Error("the way back in no longer opens this space");
    // From here the phrase has changed, so a failure must not say otherwise.
    try {
      await onUnlock(masterKey);
    } catch {
      onChangedOnly();
    }
  };

  const erase = async () => {
    if (performance.now() - askedAt.current < ARMING_MS) return;
    setFailed(false);
    setBusy(true);
    try {
      await onErase();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  if (stage.name === "newPhrase") {
    const { source } = stage;
    return (
      <PhraseSteps
        onBack={() => go({ name: "ways" })}
        onChosen={(passphrase) => putInPlace(source, passphrase)}
        failedMessage={t(source.kind === "device" ? "keyUnlock.forgot.deviceFailed" : "keyUnlock.forgot.changeFailed")}
      />
    );
  }

  if (stage.name === "recoveryKey") {
    return (
      <AuthFrame key="recoveryKey" label={t("recoveryKey.title")} title={t("recoveryKey.title")} why={t("keyUnlock.forgot.keyWhy")} scene="findKey" state={failed ? "wrong" : "calm"} onBack={onBack}>
        <form onSubmit={(event) => void checkCode(event)} noValidate>
          <Label htmlFor="recovery-key">{t("keyUnlock.forgot.keyLabel")}</Label>
          <Input
            id="recovery-key"
            value={code}
            onChange={(event) => { setCode(event.target.value); setFailed(false); }}
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={failed}
            aria-describedby={failed ? "recovery-key-error" : undefined}
            className="mb-3 mt-2 h-14 font-mono"
          />
          <Label htmlFor="recovery-key-file">{t("keyUnlock.forgot.keyFile")}</Label>
          <Input id="recovery-key-file" type="file" accept=".txt,text/plain" onChange={(event) => void readFile(event)} className="mb-4 mt-2 h-12 py-2.5" />
          {failed && <p id="recovery-key-error" role="alert" className="mb-3 font-semibold text-destructive">{t("keyUnlock.forgot.keyWrong")}</p>}
          <Button type="submit" variant="relief" size="lg" className="w-full" disabled={busy || code.trim() === ""}>{t("keyUnlock.setup.continue")}</Button>
        </form>
        <TextButton className="mt-3" onClick={() => go({ name: "ways" })}>{t("keyUnlock.back")}</TextButton>
      </AuthFrame>
    );
  }

  if (stage.name === "erase") {
    return (
      <AuthFrame key="erase" label={t("keyUnlock.forgot.confirmTitle")} title={t("keyUnlock.forgot.confirmTitle")} why={t("keyUnlock.forgot.confirmWhy")} scene="careful" onBack={onBack}>
        {failed && <p role="alert" className="mb-3 font-semibold text-destructive">{t("keyUnlock.forgot.failed")}</p>}
        <Button type="button" variant="destructive" size="lg" className="w-full rounded-xl font-semibold" disabled={busy} aria-busy={busy} onClick={() => void erase()}>{t("keyUnlock.forgot.erase")}</Button>
        <TextButton className="mt-3" disabled={busy} onClick={onRetry}>{t("keyUnlock.forgot.keep")}</TextButton>
      </AuthFrame>
    );
  }

  // Never say there is no recovery key, nor offer to erase, when the storage could not be read.
  if (ways === "unreadable") {
    return (
      <AuthFrame key="unreadable" label={t("keyUnlock.forgot.title")} title={t("keyUnlock.forgot.title")} why={t("keyUnlock.errors.localStorage")} scene="search" state="wrong" onBack={onBack}>
        <Button type="button" variant="relief" size="lg" className="w-full" onClick={() => window.location.reload()}>{t("common.retry")}</Button>
      </AuthFrame>
    );
  }

  const rescued = ways != null && (ways.device || ways.recoveryKey);
  return (
    <AuthFrame key="ways" label={t("keyUnlock.forgot.title")} title={t("keyUnlock.forgot.title")} why={ways == null ? undefined : t(rescued ? "keyUnlock.forgot.why" : "keyUnlock.forgot.whyNoWay")} scene="search" onBack={onBack}>
      {ways != null && (
        <>
          <div className="grid gap-2">
            {ways.device && (
              <Button type="button" variant="relief" size="lg" className="w-full" onClick={() => go({ name: "newPhrase", source: { kind: "device" } })}>
                <Fingerprint className="h-5 w-5" aria-hidden="true" />{t("keyUnlock.forgot.useDevice")}
              </Button>
            )}
            {ways.recoveryKey && (
              <Button type="button" variant={ways.device ? "outline" : "relief"} size="lg" className="w-full" onClick={() => go({ name: "recoveryKey" })}>
                <KeyRound className="h-5 w-5" aria-hidden="true" />{t("keyUnlock.forgot.useKey")}
              </Button>
            )}
            {!rescued && <Button type="button" variant="relief" size="lg" className="w-full" onClick={onRetry}>{t("keyUnlock.forgot.retry")}</Button>}
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-x-4">
            {rescued && <TextButton onClick={onRetry}>{t("keyUnlock.forgot.retry")}</TextButton>}
            <TextButton onClick={() => { askedAt.current = performance.now(); go({ name: "erase" }); }}>{t("keyUnlock.forgot.startOver")}</TextButton>
          </div>
        </>
      )}
    </AuthFrame>
  );
}
