import { openHelp } from "../help/navigation.ts";
import { usePwaInstall } from "../pwa/install.tsx";

/** The install action of Settings: the browser prompt when it exists, the guide otherwise. */
export function useInstallAction() {
  const install = usePwaInstall();
  const run = () => {
    if (install.canPrompt) {
      void install.promptInstall().catch(() => openHelp("installation"));
      return;
    }
    openHelp("installation");
  };
  return { installed: install.installed, canPrompt: install.canPrompt, run };
}
