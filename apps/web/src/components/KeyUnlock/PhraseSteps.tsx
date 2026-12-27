import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { askOneWord, isPhraseStrongEnough, suggestPhrase, tidyPhrase, type PhraseCheck } from "../../lib/privatePhrase.ts";
import type { SceneState } from "../../mascot/hareScenes.ts";
import CopyButton from "../CopyButton.tsx";
import { Button } from "../ui/button.tsx";
import { ChoiceButton } from "../ui/choice-button.tsx";
import { TextButton } from "./AuthFrame.tsx";
import PassphraseInput from "./PassphraseInput.tsx";
import SetupFrame from "./SetupFrame.tsx";

const ORDINALS = ["first", "second", "third", "fourth"] as const;

type Stage =
  | { name: "suggested" }
  | { name: "check"; question: PhraseCheck }
  | { name: "own" }
  | { name: "ownAgain"; first: string };

type PhraseStepsProps = {
  step?: number;
  onBack: () => void;
  /** Puts the phrase in place; rejects when it could not. */
  onChosen: (passphrase: string) => Promise<void>;
  /** What to say when `onChosen` rejects. */
  failedMessage: string;
};

/** Four suggested words then one to tap back, or a phrase of one's own written twice. */
export default function PhraseSteps({ step, onBack, onChosen, failedMessage }: PhraseStepsProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const [words, setWords] = useState(() => suggestPhrase(language));
  const [own, setOwn] = useState("");
  const [stage, setStage] = useState<Stage>({ name: "suggested" });
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const go = (next: Stage) => { setError(null); setOwn(""); setStage(next); };

  const choose = async (passphrase: string) => {
    setError(null);
    setWorking(true);
    try {
      await onChosen(passphrase);
    } catch {
      setError(failedMessage);
      setWorking(false);
    }
  };

  const answer = (word: string, question: PhraseCheck) => {
    if (word === words[question.index]) void choose(words.join(" "));
    else setError(t("keyUnlock.setup.check.wrong"));
  };

  const submitOwn = (event: FormEvent) => {
    event.preventDefault();
    if (working) return;
    if (stage.name === "ownAgain") {
      if (tidyPhrase(own) === stage.first) void choose(stage.first);
      else setError(t("keyUnlock.setup.own.different"));
    } else if (isPhraseStrongEnough(own)) go({ name: "ownAgain", first: tidyPhrase(own) });
    else setError(t("keyUnlock.setup.own.weak"));
  };

  const state: SceneState = working ? "bravo" : error != null ? "wrong" : "calm";
  const errorLine = error != null && <p id="setup-error" role="alert" className="mb-3 font-semibold text-destructive">{error}</p>;

  if (stage.name === "suggested") {
    return (
      <SetupFrame key="suggested" step={step} onBack={onBack} title={t("keyUnlock.setup.phrase.title")} why={t("keyUnlock.setup.phrase.why")} scene="write" beat={words.join()}>
        <div className="woven-foot mb-2 overflow-hidden rounded-[18px] bg-(--indigo) px-5 pb-4 pt-6 text-white">
        <ol aria-label={t("keyUnlock.setup.phrase.title")} aria-live="polite" className="mb-2 grid grid-cols-2 gap-x-3 gap-y-4 text-xl font-bold tracking-tight">
          {words.map((word, index) => (
            <li key={word}><span aria-hidden="true" className="inline-block w-5 text-[13px] font-medium text-white/80">{index + 1}</span>{word}</li>
          ))}
        </ol>
        <CopyButton text={words.join(" ")} label={t("keyUnlock.setup.phrase.copy")} />
        </div>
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
      <SetupFrame key="check" step={step} busy={working} onBack={() => go({ name: "suggested" })} title={title} scene="remember" state={state}>
        <div role="group" aria-label={title} className="mb-4 grid gap-2">
          {question.choices.map((word) => (
            <ChoiceButton key={word} disabled={working} onClick={() => answer(word, question)}>{word}</ChoiceButton>
          ))}
        </div>
        {errorLine}
        {working ? <Opening /> : <TextButton onClick={() => go({ name: "suggested" })}>{t("keyUnlock.setup.check.again")}</TextButton>}
      </SetupFrame>
    );
  }

  const again = stage.name === "ownAgain";
  return (
    <SetupFrame
      key={stage.name}
      step={step}
      busy={working}
      onBack={() => go({ name: again ? "own" : "suggested" })}
      title={t(again ? "keyUnlock.setup.own.again" : "keyUnlock.setup.own.title")}
      why={again ? undefined : t("keyUnlock.setup.own.why")}
      scene={again ? "remember" : "write"}
      state={state}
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
            disabled={working}
            aria-invalid={error != null}
            aria-describedby={error != null ? "setup-error" : undefined}
          />
        </div>
        {errorLine}
        {working ? <Opening /> : (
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
