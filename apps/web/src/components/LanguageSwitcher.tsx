import { useTranslation } from "react-i18next";

const languages = [
  { code: "en", labelKey: "language.english" },
  { code: "fr", labelKey: "language.french" },
] as const;

export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const resolvedLanguage = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const currentLanguage = resolvedLanguage.startsWith("fr") ? "fr" : "en";

  const changeLanguage = (language: string) => {
    void i18n.changeLanguage(language);
  };

  return (
    <div
      className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-1"
      role="group"
      aria-label={t("language.choose")}
    >
      {languages.map((language) => (
        <button
          key={language.code}
          type="button"
          onClick={() => changeLanguage(language.code)}
          className={`min-h-11 min-w-11 rounded-md px-4 text-sm font-semibold transition-colors ${
            currentLanguage === language.code
              ? "bg-card text-ocean-dark"
              : "text-muted-foreground hover:text-foreground"
          }`}
          aria-pressed={currentLanguage === language.code}
          aria-label={t(language.labelKey)}
        >
          {t(language.labelKey)}
        </button>
      ))}
    </div>
  );
}
