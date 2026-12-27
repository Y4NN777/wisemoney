import { useTranslation } from "react-i18next";

const LANGUAGES = [
  { code: "fr", labelKey: "language.french" },
  { code: "en", labelKey: "language.english" },
] as const;

/** The two languages side by side, one tap away: for the pages outside the app. */
export default function LanguageToggle() {
  const { i18n, t } = useTranslation();
  const current = (i18n.resolvedLanguage ?? i18n.language ?? "en").startsWith("fr") ? "fr" : "en";
  return (
    <div role="group" aria-label={t("language.choose")} className="flex rounded-[14px] border-2 border-border bg-card shadow-[0_3px_0_var(--border)]">
      {LANGUAGES.map(({ code, labelKey }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={`${code.toUpperCase()}, ${t(labelKey)}`}
          aria-pressed={current === code}
          onClick={() => void i18n.changeLanguage(code)}
          className="h-11 w-11 rounded-xl text-sm font-bold text-muted-foreground aria-pressed:bg-(--indigo) aria-pressed:text-white"
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
