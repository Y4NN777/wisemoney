import { useEffect, useRef, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { HareMood } from "../../mascot/hareRig.ts";
import { Button } from "../ui/button.tsx";
import { StageLayout } from "./AuthFrame.tsx";

const STEP_COUNT = 3;

type SetupFrameProps = {
  /** Which step of the setup this is; no progress bar outside of it. */
  step?: number | undefined;
  title: string;
  why?: string | undefined;
  /** Leaves the hare out on a phone when absent: the phrase is the only thing to look at. */
  mood?: HareMood;
  busy?: boolean;
  /** Absent once there is nothing to go back to. */
  onBack?: (() => void) | undefined;
  children: ReactNode;
};

export default function SetupFrame({ step, title, why, mood, busy = false, onBack, children }: SetupFrameProps) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  // Each screen announces itself, unless a field on it already took the focus.
  useEffect(() => {
    if (!(document.activeElement instanceof HTMLInputElement)) heading.current?.focus();
  }, [title]);

  return (
    <StageLayout
      label={t("keyUnlock.setup.aria")}
      busy={busy}
      mood={mood ?? "tell"}
      hareOnPhone={mood != null}
      header={(
        <div className="-ml-3 flex max-w-[31rem] items-center gap-3">
          {onBack == null ? <span className="h-11 w-3" /> : (
            <Button type="button" variant="ghost" size="icon" onClick={onBack} disabled={busy} aria-label={t("keyUnlock.setup.back")}>
              <ArrowLeft aria-hidden="true" />
            </Button>
          )}
          {step != null && <div role="img" aria-label={t("keyUnlock.setup.progress", { step, total: STEP_COUNT })} className="flex flex-1 gap-1.5">
            {Array.from({ length: STEP_COUNT }, (_, index) => (
              <span key={index} className={`h-[5px] flex-1 rounded-full ${index < step ? "bg-primary" : "bg-border"}`} />
            ))}
          </div>}
        </div>
      )}
      heading={(
        <>
          <h1 ref={heading} tabIndex={-1} className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight outline-none md:text-[2.75rem]">{title}</h1>
          {why != null && <p className="mt-2 text-[0.9375rem] text-muted-foreground md:text-base">{why}</p>}
        </>
      )}
    >
      {children}
    </StageLayout>
  );
}
