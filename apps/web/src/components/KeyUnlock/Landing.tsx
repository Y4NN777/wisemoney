import { HelpCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import Logo from "../Logo.tsx";
import { openHelp } from "../../help/navigation.ts";
import { useHideWiseBotLauncher } from "../../help/WiseBotProvider.tsx";
import HareShow from "../../mascot/HareShow.tsx";
import LanguageToggle from "../LanguageToggle.tsx";

type LandingOnboardingProps = {
  onStart: () => void;
  /** Opens the restore screen; offered only while this device holds no space. */
  onRestore: () => void;
  hasVault: boolean;
  /** Start was tapped while the vault flows were still loading. */
  busy?: boolean;
};

/**
 * The public landing page, kept apart from the vault flows so that a first visit paints it
 * without downloading the storage, key-derivation and application code (UX audit 2026-10).
 * One sentence, one action, and the hare that will speak for the app (mockup, tag design-v1).
 */
export default function LandingOnboarding({ onStart, onRestore, hasVault, busy = false }: LandingOnboardingProps) {
  const { t } = useTranslation();
  // The header's help button already leads to help and WiseHelp.
  useHideWiseBotLauncher();

  return (
    <main aria-label={t("keyUnlock.landing.aria")} className="grid min-h-dvh grid-rows-[auto_1fr] overflow-x-clip bg-background text-foreground md:grid-cols-[1.05fr_1fr] md:grid-rows-none">
      <section className="flex flex-col px-6 pb-8 pt-3 md:px-[clamp(2.5rem,6vw,7rem)]">
        <header className="flex items-center justify-between gap-3">
          <Logo variant="icon" className="h-12 w-12" />
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="icon" className="h-12 w-12 rounded-[14px] border-2 border-border bg-card shadow-[0_3px_0_var(--border)]" onClick={() => openHelp()} aria-label={t("helpPage.open")}>
              <HelpCircle aria-hidden="true" />
            </Button>
            <LanguageToggle />
          </div>
        </header>
        <div className="flex flex-1 flex-col justify-center gap-5 pt-5">
          <h1 className="max-w-[13ch] text-balance text-[clamp(2.25rem,10.5vw,4rem)] font-bold leading-[1.04] tracking-[-0.035em] md:text-[clamp(2.75rem,5vw,4.5rem)]">
            {t("keyUnlock.landing.title")}
          </h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Button type="button" variant="relief" size="lg" onClick={onStart} disabled={busy} aria-busy={busy}>
              {hasVault ? t("keyUnlock.landing.openVault") : t("keyUnlock.landing.start")}
            </Button>
            {!hasVault && (
              <button type="button" onClick={onRestore} disabled={busy} className="inline-flex min-h-11 items-center text-sm font-semibold text-ocean-dark">
                {t("keyUnlock.landing.restore")}
              </button>
            )}
          </div>
        </div>
      </section>
      <section className="woven-foot flex min-h-0 items-center justify-center bg-hare-stage px-2 pb-6 pt-3">
        <HareShow className="max-h-[44vh] w-[min(100%,24rem)] md:max-h-[70vh] md:w-[min(94%,42rem)]" />
      </section>
    </main>
  );
}
