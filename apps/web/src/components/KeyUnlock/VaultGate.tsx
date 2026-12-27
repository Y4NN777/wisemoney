import { useState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import {
  openWithPassphrase,
  recoveryKeyOpens,
  setupMasterKey,
  unwrapMasterKeyWithWebAuthn,
} from "../../crypto/keyManagement.ts";
import type { MasterKey } from "../../crypto/envelope.ts";
import { db } from "../../db/schema.ts";
import { lockSession, restoreSession } from "../../auth/session.ts";
import { importJSON } from "../../exportImport/index.ts";
import { useQueryClient } from "@tanstack/react-query";
import { MasterKeyContext, VaultActionsContext } from "../../lib/masterKeyContext.ts";
import { clearCachedMasterKey, getCachedMasterKey, setCachedMasterKey } from "../../lib/vaultUnlocked.ts";
import { createSpace } from "../../lib/createSpace.ts";
import { readRecoveryCode } from "../../crypto/recoveryCode.ts";
import { isPhraseStrongEnough, phraseCandidates, tidyPhrase } from "../../lib/privatePhrase.ts";
import { recordPassphraseUnlock } from "../../lib/deviceUnlockOffer.ts";
import { isStandaloneDisplayMode } from "../../lib/displayMode.ts";
import { eraseSpace } from "../../lib/eraseSpace.ts";
import { VAULT_HINT_KEY, writeVaultHint } from "../../lib/vaultHint.ts";
import { seedDefaultCategories } from "../../pillars/state/index.ts";
import { LockOpen } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import Logo from "../../components/Logo.tsx";
import LandingOnboarding from "./Landing.tsx";
import type { LandingRequest } from "./index.tsx";
import AuthFrame, { TextButton } from "./AuthFrame.tsx";
import ForgotPhrase from "./ForgotPhrase.tsx";
import PassphraseInput from "./PassphraseInput.tsx";
import SetupFlow from "./SetupFlow.tsx";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

type Flow =
  | "loading"
  | "landing"
  | "restore"
  | "setup"
  | "unlock-passphrase"
  | "unlock-webauthn"
  | "forgot"
  | "app";

type VaultGateProps = {
  onVaultUnlockedChange: (unlocked: boolean) => void;
  /** What the gate module shows while this one loads; reused until vault discovery answers. */
  pending: ReactNode;
  /** What was tapped on the landing page before this module had loaded. */
  requested: LandingRequest | null;
  onRequestHandled: () => void;
  /** The unlocked application shell; rendered once the vault is open. */
  children: ReactNode;
};

/** Setup, unlock and restore: everything behind the landing page that needs storage or keys. */
export default function VaultGate({ onVaultUnlockedChange, pending, requested, onRequestHandled, children }: VaultGateProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const translationRef = useRef(t);
  translationRef.current = t;
  const [flow, setFlow] = useState<Flow>("loading");
  const [error, setError] = useState<string | null>(null);
  const [masterKey, setMasterKey] = useState<MasterKey | null>(null);
  /** A recovery key pasted where the phrase goes. */
  const [recoveryCode, setRecoveryCode] = useState<string | undefined>(undefined);
  const [vaultUnlockFlow, setVaultUnlockFlow] = useState<"setup" | "unlock-passphrase" | "unlock-webauthn">("setup");

  useEffect(() => {
    onVaultUnlockedChange(flow === "app");
  }, [flow, onVaultUnlockedChange]);

  const openVault = async (mk: MasterKey) => {
    await restoreSession(mk);
    const meta = await db.keyMeta.get("primary");
    setVaultUnlockFlow(meta?.webAuthnHandle != null ? "unlock-webauthn" : "unlock-passphrase");
    writeVaultHint(true);
    queryClient.clear();
    setMasterKey(mk);
    setCachedMasterKey(mk);
    setFlow("app");
  };

  const lockVault = () => {
    lockSession();
    clearCachedMasterKey();
    queryClient.clear();
    setMasterKey(null);
    setError(null);
    setFlow(vaultUnlockFlow);
    // Device unlock can be enabled or disabled from Settings while the vault is
    // open, so the unlock method is re-read from keyMeta rather than remembered.
    void db.keyMeta.get("primary").then((meta) => {
      const nextFlow = meta?.webAuthnHandle != null ? "unlock-webauthn" : "unlock-passphrase";
      setVaultUnlockFlow(nextFlow);
      setFlow((current) => (current === "app" ? current : nextFlow));
    }).catch(() => undefined);
  };

  useEffect(() => {
    let active = true;
    void db.keyMeta.get("primary").then((meta) => {
      if (!active) return;
      writeVaultHint(meta != null);
      if (meta == null) {
        setVaultUnlockFlow("setup");
        setFlow(isStandaloneDisplayMode() ? "restore" : "landing");
        return;
      }
      setVaultUnlockFlow(meta.webAuthnHandle != null ? "unlock-webauthn" : "unlock-passphrase");
      // Resume an unlock from before a visit to a public page (the gate
      // unmounts there); the cached key is memory-only (see vaultUnlocked.ts).
      const cachedKey = getCachedMasterKey();
      if (cachedKey != null) {
        void openVault(cachedKey);
        return;
      }
      // A returning user goes straight to unlock; the overview stays one tap away (header link).
      setFlow(meta.webAuthnHandle != null ? "unlock-webauthn" : "unlock-passphrase");
    }).catch(() => {
      if (active) {
        setError(translationRef.current("keyUnlock.errors.localStorage"));
        setFlow("landing");
      }
    });
    return () => {
      active = false;
    };
    // Vault discovery is a mount-only operation. Translation changes must not
    // rerun it, because doing so resets the user's active unlock step.
  }, []);

  // The space was erased from another tab: this one holds a key that no longer opens anything.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === VAULT_HINT_KEY && event.newValue == null) window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const eraseAndStartOver = async () => {
    await eraseSpace();
    clearCachedMasterKey();
    queryClient.clear();
    setError(null);
    setVaultUnlockFlow("setup");
    setFlow("landing");
  };

  /** Sends the person to unlock when this device holds a space after all; false when it holds none. */
  const goToExistingSpace = async (message: string): Promise<boolean> => {
    const meta = await db.keyMeta.get("primary");
    if (meta == null) return false;
    const unlockFlow = meta.webAuthnHandle != null ? "unlock-webauthn" : "unlock-passphrase";
    writeVaultHint(true);
    setError(null);
    setVaultUnlockFlow(unlockFlow);
    setFlow(unlockFlow);
    toast(message);
    return true;
  };

  const create = async (passphrase: string, currency: string) => {
    try {
      return await createSpace({ passphrase, currency, accountName: t("captureSheet.cashName") });
    } catch (createError) {
      await goToExistingSpace(t("keyUnlock.unlock.alreadyHere"));
      throw createError;
    }
  };

  const forgot = (code?: string) => { setError(null); setRecoveryCode(code); setFlow("forgot"); };

  const start = () => setFlow(vaultUnlockFlow);
  // Restore is for a device with no space; with one, the link is not shown and a stale request is ignored.
  const restore = () => { if (vaultUnlockFlow === "setup") setFlow("restore"); };
  // Start or the restore link may have been tapped while this module was still loading: honour
  // it as soon as discovery has put the landing page in charge, and only then.
  useEffect(() => {
    if (requested == null || flow !== "landing") return;
    onRequestHandled();
    if (requested === "restore" && vaultUnlockFlow === "setup") setFlow("restore");
    else if (requested === "start") setFlow(vaultUnlockFlow);
  }, [flow, onRequestHandled, requested, vaultUnlockFlow]);

  let content: React.ReactNode;

  if (flow === "loading") {
    content = pending;
  } else if (flow === "landing") {
    content = (
      <LandingOnboarding
        onStart={start}
        onRestore={restore}
        hasVault={vaultUnlockFlow !== "setup"}
      />
    );
  } else if (flow === "restore") {
    content = (
      <RestoreWorkspace
        onBack={() => setFlow("landing")}
        onCreateNew={() => setFlow("setup")}
        onReady={openVault}
        onExisting={() => goToExistingSpace(t("keyUnlock.unlock.alreadyHere"))}
        error={error}
        setError={setError}
      />
    );
  } else if (flow === "setup") {
    content = (
      <SetupFlow onBack={() => setFlow("landing")} onCreate={create} onReady={openVault} />
    );
  } else if (flow === "unlock-passphrase") {
    content = (
      <PassphraseUnlock
        onRecoveryKey={(code) => { forgot(code); toast(t("keyUnlock.unlock.recoveryKeyPasted")); }}
        onBack={() => setFlow("landing")}
        onForgot={() => forgot()}
        onUnlock={openVault}
        error={error}
        setError={setError}
      />
    );
  } else if (flow === "forgot") {
    content = <ForgotPhrase recoveryCode={recoveryCode} onBack={() => setFlow("landing")} onRetry={() => setFlow(vaultUnlockFlow)} onUnlock={openVault} onChangedOnly={() => void goToExistingSpace(t("keyUnlock.forgot.changed"))} onErase={eraseAndStartOver} />;
  } else if (flow === "unlock-webauthn") {
    content = (
      <WebAuthnUnlock
        onBack={() => setFlow("landing")}
        onUsePassphrase={() => setFlow("unlock-passphrase")}
        onUnlock={openVault}
        error={error}
        setError={setError}
      />
    );
  } else {
    content = <AppShell masterKey={masterKey!} onLock={lockVault}>{children}</AppShell>;
  }

  return (
    <>
      {content}
    </>
  );
}

type RestoreWorkspaceProps = {
  onBack: () => void;
  onCreateNew: () => void;
  onReady: (masterKey: MasterKey) => Promise<void>;
  /** Goes to unlock when a space is there: restored but not opened, or made in another tab. */
  onExisting: () => Promise<boolean>;
  error: string | null;
  setError: (e: string | null) => void;
};

function RestoreWorkspace({ onBack, onCreateNew, onReady, onExisting, error, setError }: RestoreWorkspaceProps) {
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
        <Button type="submit" variant="relief" size="lg" disabled={submitting} className="w-full">
          {submitting ? t("keyUnlock.restore.restoring") : t("keyUnlock.restore.restore")}
        </Button>
      </form>
      <TextButton className="mt-3" disabled={submitting} onClick={onCreateNew}>{t("keyUnlock.restore.createNew")}</TextButton>
    </AuthFrame>
  );
}

type AppShellProps = {
  masterKey: MasterKey;
  onLock: () => void;
  children: ReactNode;
};

function AppShell({ masterKey, onLock, children }: AppShellProps) {
  const { t } = useTranslation();
  const [categoriesReady, setCategoriesReady] = useState(false);

  useEffect(() => {
    let active = true;
    setCategoriesReady(false);
    void seedDefaultCategories(masterKey)
      .catch(() => {
        toast.error(t("keyUnlock.errors.categoryInitialization"));
      })
      .finally(() => {
        if (active) setCategoriesReady(true);
      });
    return () => {
      active = false;
    };
  }, [masterKey]);

  if (!categoriesReady) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background p-4" aria-live="polite">
        <Logo className="h-auto w-56" />
        <p className="text-sm text-muted-foreground animate-pulse">{t("keyUnlock.loading")}</p>
      </div>
    );
  }

  return (
    <VaultActionsContext.Provider value={{ lockVault: onLock }}>
      <MasterKeyContext.Provider value={masterKey}>
        {children}
      </MasterKeyContext.Provider>
    </VaultActionsContext.Provider>
  );
}

type PassphraseUnlockProps = {
  /** The recovery key of this space was given instead of the phrase. */
  onRecoveryKey: (code: string) => void;
  onBack: () => void;
  onForgot: () => void;
  onUnlock: (masterKey: MasterKey) => Promise<void>;
  error: string | null;
  setError: (e: string | null) => void;
};

function PassphraseUnlock({ onRecoveryKey, onBack, onForgot, onUnlock, error, setError }: PassphraseUnlockProps) {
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
        // The key is copied right after the phrase at setup, so it is often what gets pasted here.
        if (await readRecoveryCode(passphrase) != null) {
          if (await recoveryKeyOpens(passphrase)) onRecoveryKey(passphrase);
          else setError(t("keyUnlock.unlock.errors.otherRecoveryKey"));
          return;
        }
        let masterKey: MasterKey | null = null;
        for (const candidate of phraseCandidates(passphrase)) masterKey ??= await openWithPassphrase(candidate);
        if (masterKey == null) {
          setError(t("keyUnlock.unlock.errors.incorrectPassphrase"));
          setSubmitting(false);
          return;
        }
        recordPassphraseUnlock();
        await onUnlock(masterKey);
      } catch {
        setError(t("keyUnlock.unlock.errors.unlockFailed"));
      } finally {
        setSubmitting(false);
      }
    })();
  };

  return (
    <AuthFrame label={t("keyUnlock.unlock.aria")} title={t("keyUnlock.unlock.title")} scene="open" state={error != null ? "wrong" : "calm"} onBack={onBack}>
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
        <Button type="submit" variant="relief" size="lg" disabled={submitting} className="w-full">
          {submitting ? t("keyUnlock.unlock.unlocking") : t("keyUnlock.unlock.unlock")}
        </Button>
      </form>
      <TextButton className="mt-3" disabled={submitting} onClick={onForgot}>{t("keyUnlock.forgot.title")}</TextButton>
    </AuthFrame>
  );
}

type WebAuthnUnlockProps = {
  onBack: () => void;
  onUsePassphrase: () => void;
  onUnlock: (masterKey: MasterKey) => Promise<void>;
  error: string | null;
  setError: (e: string | null) => void;
};

function WebAuthnUnlock({ onBack, onUsePassphrase, onUnlock, error, setError }: WebAuthnUnlockProps) {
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
    <AuthFrame label={t("keyUnlock.unlock.aria")} title={t("keyUnlock.unlock.title")} why={t("keyUnlock.unlock.deviceUnlockHint")} scene="device" state={error != null ? "wrong" : "calm"} onBack={onBack}>
      {error != null && <p role="alert" className="mb-3 font-semibold text-destructive">{error}</p>}
      <Button type="button" variant="relief" size="lg" onClick={handleUnlock} disabled={submitting} className="w-full">
        <LockOpen className="h-4 w-4" />
        {submitting ? t("keyUnlock.unlock.webauthnAuthenticating") : t("keyUnlock.unlock.unlock")}
      </Button>
      <TextButton className="mt-3" onClick={onUsePassphrase}>{t("keyUnlock.unlock.usePassphrase")}</TextButton>
    </AuthFrame>
  );
}
