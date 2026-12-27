import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useHideWiseBotLauncher } from "../../help/WiseBotProvider.tsx";
import Hare from "../../mascot/Hare.tsx";
import type { HareMood } from "../../mascot/hareRig.ts";
import LanguageToggle from "../LanguageToggle.tsx";
import HelpButton from "../HelpButton.tsx";
import { Button } from "../ui/button.tsx";

type AuthFrameProps = {
  label: string;
  title: string;
  why?: string | undefined;
  mood: HareMood;
  onBack: () => void;
  children: ReactNode;
};

type StageLayoutProps = {
  label: string;
  busy?: boolean;
  header: ReactNode;
  heading: ReactNode;
  mood: HareMood;
  /** On a phone the hare stands beside the title; leave it out when only the content should be looked at. */
  hareOnPhone?: boolean;
  children: ReactNode;
};

/** One column with a small hare on a phone; on a wide screen, the arrival page's halves with the hare in full. */
export function StageLayout({ label, busy = false, header, heading, mood, hareOnPhone = true, children }: StageLayoutProps) {
  // Help is in the header, or on the page before; the floating button would cover the stage.
  useHideWiseBotLauncher();
  return (
    <main aria-label={label} aria-busy={busy} className="woven-top min-h-dvh bg-background text-foreground md:grid md:grid-cols-[1.05fr_1fr] md:border-t-0">
      <div className="flex flex-col px-5 pb-8 pt-3 md:px-[clamp(2.5rem,6vw,7rem)]">
        {header}
        <div className="mx-auto w-full max-w-[30rem] pt-3 md:mx-0 md:my-auto md:py-8">
          <div className="mb-4 flex items-center justify-between gap-3 md:mb-6">
            <div className="min-w-0">{heading}</div>
            {hareOnPhone && <Hare mood={mood} className="h-[131px] md:hidden" />}
          </div>
          {children}
        </div>
      </div>
      <div className="woven-foot hidden items-center justify-center bg-hare-stage md:flex">
        <Hare mood={mood} className="h-[min(27.5rem,60vh)]" />
      </div>
    </main>
  );
}

/** The screens a space opens from: open, forgotten phrase, restore. One title, the hare, one form. */
export default function AuthFrame({ label, title, why, mood, onBack, children }: AuthFrameProps) {
  const { t } = useTranslation();
  return (
    <StageLayout
      label={label}
      mood={mood}
      header={(
        <header className="flex w-full items-center justify-between gap-1">
          <Button type="button" variant="ghost" onClick={onBack} className="-ml-3 h-11 gap-2 px-3" aria-label={t("keyUnlock.backToOverview")} title={t("keyUnlock.backToOverview")}>
            <ArrowLeft className="h-4 w-4" />
            {/* A returning user opens on unlock: the way to the overview stays named on a phone. */}
            <span>{t("keyUnlock.overview")}</span>
          </Button>
          <div className="flex items-center gap-2">
            <HelpButton />
            <LanguageToggle />
          </div>
        </header>
      )}
      heading={(
        <>
          <h1 className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight md:text-[2.75rem]">{title}</h1>
          {why != null && <p className="mt-2 text-[0.9375rem] text-muted-foreground md:text-base">{why}</p>}
        </>
      )}
    >
      {children}
    </StageLayout>
  );
}

export function TextButton({ onClick, disabled = false, className = "", children }: { onClick: () => void; disabled?: boolean; className?: string; children: ReactNode }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ocean-dark disabled:opacity-60 ${className}`}>{children}</button>;
}
