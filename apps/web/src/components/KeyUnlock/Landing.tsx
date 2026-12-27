import { lazy, Suspense } from "react";
import { HelpCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import Logo from "../Logo.tsx";
import { openHelp } from "../../help/navigation.ts";
import { useHideWiseBotLauncher } from "../../help/WiseBotProvider.tsx";
import Hare from "../../mascot/Hare.tsx";

// The dropdown library behind the language switcher is as large as the rest of this page, so it
// arrives after the first paint; the placeholder keeps the header from shifting.
const LanguageSwitcher = lazy(() => import("../LanguageSwitcher.tsx"));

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
          <div className="-mr-2 flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" onClick={() => openHelp()} aria-label={t("helpPage.open")}>
              <HelpCircle aria-hidden="true" />
            </Button>
            <Suspense fallback={<span aria-hidden="true" className="block h-11 w-[72px]" />}><LanguageSwitcher compact /></Suspense>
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
      <section className="woven-foot flex min-h-0 items-center justify-center bg-hare-stage px-4 pb-8 pt-6">
        <Hare mood="hello" className="h-[min(18.75rem,40vh)] md:h-[min(27.5rem,60vh)]" />
      </section>
    </main>
  );
}
