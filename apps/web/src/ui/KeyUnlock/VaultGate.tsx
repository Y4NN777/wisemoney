import { useState, useEffect, useRef, type ReactNode } from "react";
import type { MasterKey } from "@/crypto/envelope.ts";
import { forgetEventPayloads } from "@/domain/openedEvents.ts";
import { db } from "@/db/schema.ts";
import { lockSession, restoreSession } from "@/auth/session.ts";
import { useQueryClient } from "@tanstack/react-query";
import { clearCachedMasterKey, getCachedMasterKey, setCachedMasterKey } from "@/vault/vaultUnlocked.ts";
import { createSpace } from "@/vault/createSpace.ts";
import { isStandaloneDisplayMode } from "@/lib/displayMode.ts";
import { eraseSpace } from "@/vault/eraseSpace.ts";
import { VAULT_HINT_KEY, writeVaultHint } from "@/vault/vaultHint.ts";
import LandingOnboarding from "./Landing.tsx";
import type { LandingRequest } from "./index.tsx";
import ForgotPhrase from "./ForgotPhrase.tsx";
import SetupFlow from "./SetupFlow.tsx";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { RestoreWorkspace } from "./RestoreWorkspace.tsx";
import { PassphraseUnlock } from "./PassphraseUnlock.tsx";
import { WebAuthnUnlock } from "./WebAuthnUnlock.tsx";
import { UnlockedApp } from "./UnlockedApp.tsx";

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
    forgetEventPayloads();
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
    forgetEventPayloads();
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
    content = <UnlockedApp masterKey={masterKey!} onLock={lockVault}>{children}</UnlockedApp>;
  }

  return (
    <>
      {content}
    </>
  );
}
