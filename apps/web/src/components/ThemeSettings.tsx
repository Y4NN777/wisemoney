import { Moon, MonitorCog, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../theme/ThemeProvider.tsx";
import type { ThemePreference } from "../theme/theme.ts";

const options: Array<{ value: ThemePreference; icon: typeof Sun }> = [
  { value: "system", icon: MonitorCog },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
];

export default function ThemeSettings() {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("settings.appearance.choice")}>
      {options.map((option) => {
        const Icon = option.icon;
        const selected = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setPreference(option.value)}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 transition-colors ${selected ? "border-ocean-primary bg-ocean-wash text-ocean-dark" : "border-input bg-card text-foreground hover:bg-accent/60"}`}
          >
            <Icon className="h-4 w-4" />
            <span className="text-sm font-semibold">{t(`settings.appearance.options.${option.value}`)}</span>
          </button>
        );
      })}
    </div>
  );
}
