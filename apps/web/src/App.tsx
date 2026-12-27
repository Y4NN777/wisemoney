import { lazy, Suspense, useState } from "react";
import { RouterProvider } from "@tanstack/react-router";
import AppUpdater from "./pwa/AppUpdater.tsx";
import { PwaInstallProvider } from "./pwa/install.tsx";
import { HelpChatProvider } from "./help/HelpChatProvider.tsx";
import { router } from "./router.ts";
import { VaultUnlockedSetterContext } from "./vault/vaultUnlocked.ts";

// Toasts only fire from inside the app, so the toast library loads after the first paint.
const Toaster = lazy(() => import("./components/ui/sonner.tsx").then((module) => ({ default: module.Toaster })));

export default function App() {
  const [vaultUnlocked, setVaultUnlocked] = useState(false);

  return (
    <PwaInstallProvider>
      <VaultUnlockedSetterContext.Provider value={setVaultUnlocked}>
        <HelpChatProvider vaultUnlocked={vaultUnlocked}>
          <Suspense fallback={null}><Toaster /></Suspense>
          <AppUpdater vaultUnlocked={vaultUnlocked} />
          <RouterProvider router={router} />
        </HelpChatProvider>
      </VaultUnlockedSetterContext.Provider>
    </PwaInstallProvider>
  );
}
