import { useState, useEffect, type ReactNode } from "react";
import type { MasterKey } from "@/crypto/envelope.ts";
import { MasterKeyContext, VaultActionsContext } from "@/vault/masterKeyContext.ts";
import { seedDefaultCategories } from "@/pillars/state/index.ts";
import Logo from "@/components/Logo.tsx";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

type UnlockedAppProps = {
  masterKey: MasterKey;
  onLock: () => void;
  children: ReactNode;
};

export function UnlockedApp({ masterKey, onLock, children }: UnlockedAppProps) {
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
