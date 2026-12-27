import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Check, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOpenCaptureSheet } from "../components/CaptureSheet/index.tsx";
import { Button } from "../components/ui/button.tsx";
import type { FinancialStateSnapshot } from "../domain/financialState.ts";
import HareScene from "../mascot/HareScene.tsx";
import type { SceneName } from "../mascot/hareScenes.ts";
import AccountsSheet from "./AccountsSheet.tsx";
import BudgetSheet from "./BudgetSheet.tsx";
import { GUIDE_STEPS, type Guide, type GuideStep } from "./firstSession.ts";

const SCENES: Record<GuideStep, SceneName> = { accounts: "accounts", movement: "expense", plan: "budget" };

type StartGuideProps = {
  guide: Guide;
  snapshot: FinancialStateSnapshot;
  defaultAccountNames: readonly string[];
  /** The step last seen, kept by Home: this section is drawn again when the first movement arrives. */
  lastStep: MutableRefObject<GuideStep | null | undefined>;
  /** The whole page while nothing is recorded; then a section above Home. */
  asPage: boolean;
  /** Puts the rest off, or closes the finished guide. */
  onClose: () => void;
};

/** « Pour commencer »: three things to do, the one to do now is a button; on the first page the hare acts it out. */
export default function StartGuide({ guide, snapshot, defaultAccountNames, lastStep, asPage, onClose }: StartGuideProps) {
  const { t } = useTranslation();
  const openCapture = useOpenCaptureSheet();
  const [sheet, setSheet] = useState<"accounts" | "plan" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { done, next } = guide;
  const finished = next == null;
  // The button that was just used is gone: the focus goes to the title, not to the top of the page.
  useEffect(() => {
    if (lastStep.current !== undefined && lastStep.current !== next) heading.current?.focus();
    lastStep.current = next;
  }, [lastStep, next]);
  const Title = asPage ? "h1" : "h2";
  const doneCount = GUIDE_STEPS.filter((step) => done[step]).length;
  // The row that opened the sheet is no longer a button once its step is done.
  const focusAfter = () => heading.current;
  const start = (step: GuideStep) => { if (step === "movement") openCapture("transaction", "expense"); else setSheet(step); };

  return (
    <section aria-labelledby="start-guide-title" data-coach-quiet="" className={asPage ? "grid gap-4 md:min-h-[min(36rem,calc(100dvh-8rem))] md:grid-cols-2 md:gap-8" : "grid gap-4 rounded-[18px] border border-border bg-card p-4"}>
      {/* Once Home has numbers to show, they come first: the list stays, the scene goes. */}
      {asPage && (
        <div className="woven-foot order-first flex h-40 justify-center overflow-hidden rounded-[18px] bg-hare-stage pb-3 pt-4 md:order-last md:h-auto md:items-center md:p-6">
          <HareScene scene={SCENES[next ?? "plan"]} state={finished ? "bravo" : "calm"} className="h-full md:h-auto md:w-[min(100%,32rem)]" />
        </div>
      )}
      <div className="md:self-center">
        <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
          <Title ref={heading} id="start-guide-title" tabIndex={-1} className={`text-balance font-bold tracking-tight outline-none ${asPage ? "text-[1.75rem] leading-tight md:text-4xl" : "text-lg"}`}>
            {t(finished ? "firstSession.ready" : "firstSession.title")}
          </Title>
          {(finished || done.movement) && <Button type="button" variant="ghost" className="-mr-3 shrink-0" onClick={onClose}>{t(finished ? "firstSession.close" : "firstSession.later")}</Button>}
        </div>
        <p role="status" className="sr-only">{t("firstSession.progress", { count: doneCount, total: GUIDE_STEPS.length })}</p>
        <ol className="grid gap-2">
          {GUIDE_STEPS.map((step, index) => <GuideRow key={step} step={step} number={index + 1} status={done[step] ? "done" : step === next ? "now" : "ahead"} onStart={() => start(step)} />)}
        </ol>
      </div>
      <AccountsSheet open={sheet === "accounts"} onClose={() => setSheet(null)} focusAfter={focusAfter} currency={snapshot.baseCurrency} defaultAccountNames={defaultAccountNames} />
      <BudgetSheet open={sheet === "plan"} onClose={() => setSheet(null)} focusAfter={focusAfter} snapshot={snapshot} />
    </section>
  );
}

function GuideRow({ step, number, status, onStart }: { step: GuideStep; number: number; status: "done" | "now" | "ahead"; onStart: () => void }) {
  const { t } = useTranslation();
  if (status === "done") {
    return (
      <li className="flex min-h-11 items-center gap-3 px-4 font-semibold text-positive">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-positive text-card"><Check className="h-4 w-4" aria-hidden="true" /></span>
        {t(`firstSession.${step}.done`)}
      </li>
    );
  }
  const content = (
    <>
      <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${status === "now" ? "bg-primary-foreground text-primary" : "border border-input"}`}>{number}</span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block font-semibold">{t(`firstSession.${step}.title`)}</span>
        <span className="block text-sm font-normal">{t(`firstSession.${step}.why`)}</span>
      </span>
    </>
  );
  if (status === "ahead") return <li className="flex min-h-14 items-center gap-3 rounded-[14px] border border-dashed border-input px-4 py-2 text-muted-foreground">{content}</li>;
  return (
    <li aria-current="step">
      <Button type="button" variant="relief" onClick={onStart} className="mb-1 h-auto min-h-16 w-full justify-start gap-3 whitespace-normal rounded-[14px] px-4 py-2 text-base">
        {content}
        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
      </Button>
    </li>
  );
}
