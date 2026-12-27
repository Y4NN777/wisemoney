import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Check, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DEFAULT_BASE_CURRENCY, guessBaseCurrency } from "../../domain/currencyStore.ts";
import { useHideWiseBotLauncher } from "../../help/WiseBotProvider.tsx";
import { askOneWord, isPhraseStrongEnough, suggestPhrase, tidyPhrase, type PhraseCheck } from "../../lib/privatePhrase.ts";
import Hare from "../../mascot/Hare.tsx";
import type { HareMood } from "../../mascot/hareRig.ts";
import { currencyName } from "../../types/currencyNames.ts";
import { currencyOptions } from "../../types/currencyOptions.ts";
import { Button } from "../ui/button.tsx";
import { ChoiceButton } from "../ui/choice-button.tsx";
import PassphraseInput from "./PassphraseInput.tsx";

const STEP_COUNT = 2;
const LISTED_CURRENCIES = [DEFAULT_BASE_CURRENCY, "EUR", "USD"];
const ORDINALS = ["first", "second", "third", "fourth"] as const;

type Stage =
  | { name: "currency" }
  | { name: "suggested" }
  | { name: "check"; question: PhraseCheck }
  | { name: "own" }
  | { name: "ownAgain"; first: string };

type SetupFlowProps = {
  onBack: () => void;
  /** Creates the space; rejects when it could not. */
  onCreate: (passphrase: string, currency: string) => Promise<void>;
};

/** Currency, then the private phrase, then proof that it was noted: one thing per screen. */
export default function SetupFlow({ onBack, onCreate }: SetupFlowProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  useHideWiseBotLauncher();

  const guessed = useMemo(() => guessBaseCurrency(typeof navigator === "undefined" ? [] : navigator.languages), []);
  const [currency, setCurrency] = useState(guessed);
  const [otherCurrency, setOtherCurrency] = useState(false);
  const [words, setWords] = useState(() => suggestPhrase(language));
  const [own, setOwn] = useState("");
  const [stage, setStage] = useState<Stage>({ name: "currency" });
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const go = (next: Stage) => { setError(null); setOwn(""); setStage(next); };

  const create = async (passphrase: string) => {
    setError(null);
    setCreating(true);
    try {
      await onCreate(passphrase, currency);
    } catch {
      setError(t("keyUnlock.setup.errors.failed"));
      setCreating(false);
    }
  };

  const answer = (word: string, question: PhraseCheck) => {
    if (word === words[question.index]) void create(words.join(" "));
    else setError(t("keyUnlock.setup.check.wrong"));
  };

  const submitOwn = (event: FormEvent) => {
    event.preventDefault();
    if (creating) return;
    if (stage.name === "ownAgain") {
      if (tidyPhrase(own) === stage.first) void create(stage.first);
      else setError(t("keyUnlock.setup.own.different"));
    } else if (isPhraseStrongEnough(own)) go({ name: "ownAgain", first: tidyPhrase(own) });
    else setError(t("keyUnlock.setup.own.weak"));
  };

  const mood = (calm: HareMood): HareMood => (creating ? "bravo" : error != null ? "wrong" : calm);
  const errorLine = error != null && <p id="setup-error" role="alert" className="mb-3 font-semibold text-destructive">{error}</p>;

  if (stage.name === "currency") {
    const listed = [...new Set([guessed, ...LISTED_CURRENCIES])];
    return (
      <SetupFrame step={1} onBack={onBack} title={t("keyUnlock.setup.currency.title")} mood="ask">
        <div role="group" aria-label={t("keyUnlock.setup.currency.title")} className="mb-5 grid gap-2">
          {listed.map((code) => (
            <ChoiceButton key={code} aria-pressed={!otherCurrency && currency === code} onClick={() => { setOtherCurrency(false); setCurrency(code); }}>
              <strong className="w-12">{code}</strong>
              <span className="min-w-0 flex-1 first-letter:uppercase">{currencyName(code, language)}</span>
              {!otherCurrency && currency === code && <Check className="h-5 w-5 text-ocean-primary" aria-hidden="true" />}
            </ChoiceButton>
          ))}
          {otherCurrency ? (
            <select
              autoFocus
              aria-label={t("keyUnlock.setup.currency.other")}
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              className="min-h-14 w-full rounded-[13px] border-2 border-input bg-card px-3 text-base"
            >
              {currencyOptions(language).map(({ code, name }) => <option key={code} value={code}>{name === code ? code : `${name} (${code})`}</option>)}
            </select>
          ) : (
            <ChoiceButton onClick={() => setOtherCurrency(true)}>
              <span className="flex-1">{t("keyUnlock.setup.currency.other")}</span>
              <ChevronRight className="h-5 w-5 text-ocean-primary" aria-hidden="true" />
            </ChoiceButton>
          )}
        </div>
        <Button type="button" variant="relief" size="lg" className="w-full" onClick={() => go({ name: "suggested" })}>
          {t("keyUnlock.setup.continue")}
        </Button>
      </SetupFrame>
    );
  }

  if (stage.name === "suggested") {
    return (
      <SetupFrame key="suggested" step={2} onBack={() => go({ name: "currency" })} title={t("keyUnlock.setup.phrase.title")} why={t("keyUnlock.setup.phrase.why")}>
        <ol aria-label={t("keyUnlock.setup.phrase.title")} aria-live="polite" className="woven-foot mb-2 grid grid-cols-2 gap-x-3 gap-y-4 overflow-hidden rounded-[18px] bg-(--indigo) px-5 pb-8 pt-6 text-xl font-bold tracking-tight text-white">
          {words.map((word, index) => (
            <li key={word}><span aria-hidden="true" className="inline-block w-5 text-[13px] font-medium text-white/80">{index + 1}</span>{word}</li>
          ))}
        </ol>
        <div className="mb-3 flex flex-wrap justify-between gap-x-4">
          <TextButton onClick={() => setWords(suggestPhrase(language))}>{t("keyUnlock.setup.phrase.others")}</TextButton>
          <TextButton onClick={() => go({ name: "own" })}>{t("keyUnlock.setup.phrase.own")}</TextButton>
        </div>
        <Button type="button" variant="relief" size="lg" className="w-full" onClick={() => go({ name: "check", question: askOneWord(words, language) })}>
          {t("keyUnlock.setup.phrase.noted")}
        </Button>
      </SetupFrame>
    );
  }

  if (stage.name === "check") {
    const { question } = stage;
    const title = t(`keyUnlock.setup.check.${ORDINALS[question.index] ?? "first"}`);
    return (
      <SetupFrame key="check" step={2} busy={creating} onBack={() => go({ name: "suggested" })} title={title} mood={mood("think")}>
        <div role="group" aria-label={title} className="mb-4 grid gap-2">
          {question.choices.map((word) => (
            <ChoiceButton key={word} disabled={creating} onClick={() => answer(word, question)}>{word}</ChoiceButton>
          ))}
        </div>
        {errorLine}
        {creating ? <Opening /> : <TextButton onClick={() => go({ name: "suggested" })}>{t("keyUnlock.setup.check.again")}</TextButton>}
      </SetupFrame>
    );
  }

  const again = stage.name === "ownAgain";
  return (
    <SetupFrame
      key={stage.name}
      step={2}
      busy={creating}
      onBack={() => go({ name: again ? "own" : "suggested" })}
      title={t(again ? "keyUnlock.setup.own.again" : "keyUnlock.setup.own.title")}
      why={again ? undefined : t("keyUnlock.setup.own.why")}
      mood={mood("think")}
    >
      <form onSubmit={submitOwn} noValidate>
        <div className="mb-4">
          <PassphraseInput
            id="setup-passphrase"
            aria-label={t("keyUnlock.login.passphraseTitle")}
            value={own}
            onChange={(event) => { setOwn(event.target.value); setError(null); }}
            autoComplete="new-password"
            autoFocus
            disabled={creating}
            aria-invalid={error != null}
            aria-describedby={error != null ? "setup-error" : undefined}
          />
        </div>
        {errorLine}
        {creating ? <Opening /> : (
          <Button type="submit" variant="relief" size="lg" className="w-full">
            {t(again ? "keyUnlock.setup.own.open" : "keyUnlock.setup.continue")}
          </Button>
        )}
      </form>
      {!again && <TextButton className="mt-3" onClick={() => go({ name: "suggested" })}>{t("keyUnlock.setup.own.suggest")}</TextButton>}
    </SetupFrame>
  );
}

function Opening() {
  const { t } = useTranslation();
  return <p role="status" className="min-h-11 font-semibold text-muted-foreground">{t("keyUnlock.setup.submitting")}</p>;
}

function TextButton({ onClick, className = "", children }: { onClick: () => void; className?: string; children: ReactNode }) {
  return <button type="button" onClick={onClick} className={`inline-flex min-h-11 items-center text-sm font-semibold text-ocean-dark ${className}`}>{children}</button>;
}

type SetupFrameProps = {
  step: number;
  title: string;
  why?: string | undefined;
  /** Leaves the hare out when absent: the phrase is the only thing to look at. */
  mood?: HareMood;
  busy?: boolean;
  onBack: () => void;
  children: ReactNode;
};

function SetupFrame({ step, title, why, mood, busy = false, onBack, children }: SetupFrameProps) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  // Each screen announces itself, unless a field on it already took the focus.
  useEffect(() => {
    if (!(document.activeElement instanceof HTMLInputElement)) heading.current?.focus();
  }, [title]);

  return (
    <main aria-label={t("keyUnlock.setup.aria")} aria-busy={busy} className="woven-top min-h-dvh bg-background px-5 pb-8 pt-4 text-foreground md:pt-[7vh]">
      <div className="mx-auto w-full max-w-[30rem]">
        <div className="-ml-3 mb-3 flex items-center gap-3">
          <Button type="button" variant="ghost" size="icon" onClick={onBack} disabled={busy} aria-label={t("keyUnlock.setup.back")}>
            <ArrowLeft aria-hidden="true" />
          </Button>
          <div role="img" aria-label={t("keyUnlock.setup.progress", { step, total: STEP_COUNT })} className="flex flex-1 gap-1.5">
            {Array.from({ length: STEP_COUNT }, (_, index) => (
              <span key={index} className={`h-[5px] flex-1 rounded-full ${index < step ? "bg-primary" : "bg-border"}`} />
            ))}
          </div>
        </div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 ref={heading} tabIndex={-1} className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight outline-none md:text-4xl">{title}</h1>
            {why != null && <p className="mt-2 text-[0.9375rem] text-muted-foreground">{why}</p>}
          </div>
          {mood != null && <Hare mood={mood} className="h-[131px]" />}
        </div>
        {children}
      </div>
    </main>
  );
}
