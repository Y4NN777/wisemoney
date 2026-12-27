import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import Hare from "../../mascot/Hare.tsx";
import type { HareMood } from "../../mascot/hareRig.ts";
import LanguageToggle from "../LanguageToggle.tsx";
import Logo from "../Logo.tsx";
import { Button } from "../ui/button.tsx";

type AuthFrameProps = {
  label: string;
  title: string;
  why?: string | undefined;
  mood: HareMood;
  onBack: () => void;
  children: ReactNode;
};

/** The screens a space opens from: open, forgotten phrase, restore. One title, the hare, one form. */
export default function AuthFrame({ label, title, why, mood, onBack, children }: AuthFrameProps) {
  const { t } = useTranslation();
  return (
    <main aria-label={label} className="woven-top min-h-dvh bg-background px-5 pb-8 text-foreground">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-3">
        <Logo variant="icon" className="h-9 w-9" />
        <div className="flex items-center gap-1">
          <LanguageToggle />
          <Button type="button" variant="ghost" onClick={onBack} className="h-11 gap-2 px-3" aria-label={t("keyUnlock.backToOverview")} title={t("keyUnlock.backToOverview")}>
            <ArrowLeft className="h-4 w-4" />
            {/* A returning user opens on unlock: the way to the overview stays named on a phone. */}
            <span>{t("keyUnlock.overview")}</span>
          </Button>
        </div>
      </header>
      <div className="mx-auto w-full max-w-[30rem] pt-4 md:pt-[7vh]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight md:text-4xl">{title}</h1>
            {why != null && <p className="mt-2 text-[0.9375rem] text-muted-foreground">{why}</p>}
          </div>
          <Hare mood={mood} className="h-[131px]" />
        </div>
        {children}
      </div>
    </main>
  );
}

export function TextButton({ onClick, disabled = false, className = "", children }: { onClick: () => void; disabled?: boolean; className?: string; children: ReactNode }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ocean-dark disabled:opacity-60 ${className}`}>{children}</button>;
}
