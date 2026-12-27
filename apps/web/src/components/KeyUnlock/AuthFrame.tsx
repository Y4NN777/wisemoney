import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useHideWiseBotLauncher } from "../../help/WiseBotProvider.tsx";
import Hare from "../../mascot/Hare.tsx";
import HareScene from "../../mascot/HareScene.tsx";
import type { SceneName, SceneState } from "../../mascot/hareScenes.ts";
import { useWideScreen } from "../../lib/useWideScreen.ts";
import LanguageToggle from "../LanguageToggle.tsx";
import HelpButton from "../HelpButton.tsx";
import { Button } from "../ui/button.tsx";

type AuthFrameProps = {
  label: string;
  title: string;
  why?: string | undefined;
  /** What the hare acts out. Without one the page is seen often: only its head, beside the title. */
  scene?: SceneName;
  state?: SceneState;
  onBack: () => void;
  children: ReactNode;
};

type StageLayoutProps = {
  label: string;
  busy?: boolean;
  header: ReactNode;
  heading: ReactNode;
  scene: SceneName;
  state?: SceneState;
  /** Plays the scene again each time it changes. */
  beat?: string | number | undefined;
  children: ReactNode;
};

/** The hare acts out the step: in a band above the title on a phone, in half of the window on a wide screen. */
export function StageLayout({ label, busy = false, header, heading, scene, state = "calm", beat, children }: StageLayoutProps) {
  // Help is in the header, or on the page before; the floating button would cover the stage.
  useHideWiseBotLauncher();
  const wide = useWideScreen();
  return (
    <main aria-label={label} aria-busy={busy} className="woven-top min-h-dvh bg-background text-foreground md:grid md:grid-cols-[1.05fr_1fr] md:border-t-0">
      <div className="flex flex-col px-5 pb-8 pt-3 md:px-[clamp(2.5rem,6vw,7rem)]">
        {header}
        <div className="mx-auto w-full max-w-[30rem] pt-3 md:mx-0 md:my-auto md:py-8">
          <div className="woven-foot mb-4 flex h-44 justify-center overflow-hidden rounded-[18px] bg-hare-stage pb-3 pt-5 md:hidden">
            {!wide && <HareScene scene={scene} state={state} beat={beat} className="h-full" />}
          </div>
          <div className="mb-4 md:mb-6">{heading}</div>
          {children}
        </div>
      </div>
      <div className="woven-foot hidden items-center justify-center bg-hare-stage md:flex">
        {wide && <HareScene scene={scene} state={state} beat={beat} className="max-h-[66vh] w-[min(88%,38rem)]" />}
      </div>
    </main>
  );
}

/** The screens a space opens from: open, forgotten phrase, restore. One title, the hare, one form. */
export default function AuthFrame({ label, title, why, scene, state = "calm", onBack, children }: AuthFrameProps) {
  const { t } = useTranslation();
  useHideWiseBotLauncher();
  const header = (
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
  );
  if (scene == null) {
    return (
      <main aria-label={label} className="woven-top flex min-h-dvh flex-col bg-background px-5 pb-8 pt-3 text-foreground md:px-8">
        {header}
        <div className="mx-auto w-full max-w-[26rem] pt-8 md:my-auto md:pt-0">
          <span aria-hidden="true" className="mb-4 flex h-18 w-18 justify-center overflow-hidden rounded-full bg-hare-stage pt-1.5">
            <Hare mood={state === "wrong" ? "wrong" : "rest"} className="h-28" />
          </span>
          <h1 className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight md:text-4xl">{title}</h1>
          {why != null && <p className="mt-2 text-[0.9375rem] text-muted-foreground md:text-base">{why}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    );
  }
  return (
    <StageLayout
      label={label}
      scene={scene}
      state={state}
      header={header}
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
