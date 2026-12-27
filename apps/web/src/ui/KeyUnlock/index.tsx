import { lazy, Suspense, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Logo from "@/components/Logo.tsx";
import { isStandaloneDisplayMode } from "@/lib/displayMode.ts";
import { readVaultHint } from "@/vault/vaultHint.ts";
import { getCachedMasterKey } from "@/vault/vaultUnlocked.ts";
import LandingOnboarding from "./Landing.tsx";

const VaultGate = lazy(() => import("./VaultGate.tsx"));

function GateLoading() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background p-4" aria-live="polite">
      <Logo className="w-56 h-auto" />
      <p className="text-sm text-muted-foreground animate-pulse">{t("keyUnlock.loading")}</p>
    </div>
  );
}

export type LandingRequest = "start" | "restore";

type KeyUnlockProps = {
  onVaultUnlockedChange: (unlocked: boolean) => void;
  /** The unlocked application shell; rendered once the vault is open. */
  children: ReactNode;
};

/**
 * The vault gate. The landing page paints from this small module; the vault flows (storage,
 * key derivation, setup, unlock, restore) arrive in their own chunk and take over once they
 * know whether a space exists. A tap on Start or on the restore link before then is remembered
 * and honoured.
 */
export default function KeyUnlock({ onVaultUnlockedChange, children }: KeyUnlockProps) {
  // What was tapped on the landing page before the vault flows had loaded, if anything.
  const [requested, setRequested] = useState<LandingRequest | null>(null);
  const [hasVaultHint] = useState(readVaultHint);
  // An installed app with no space opens on the restore screen, a space still unlocked in memory
  // (back from a public page) reopens directly, and a device that holds a space opens on unlock:
  // none of them passes through the landing page.
  const pending = isStandaloneDisplayMode() || hasVaultHint || getCachedMasterKey() != null
    ? <GateLoading />
    : <LandingOnboarding hasVault={hasVaultHint} busy={requested != null} onStart={() => setRequested("start")} onRestore={() => setRequested("restore")} />;
  return (
    <Suspense fallback={pending}>
      <VaultGate
        onVaultUnlockedChange={onVaultUnlockedChange}
        pending={pending}
        requested={requested}
        onRequestHandled={() => setRequested(null)}
      >
        {children}
      </VaultGate>
    </Suspense>
  );
}
