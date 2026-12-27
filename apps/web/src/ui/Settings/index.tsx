import { Link } from "@tanstack/react-router";
import { ArrowLeft, BellRing, Bot, ChevronRight, Coins, DatabaseBackup, Info, Languages, Mic, ShieldCheck, Sparkles, SunMoon, WalletCards, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import IconTile from "@/components/IconTile.tsx";
import { Route as SettingsRoute, parseSettingsSearch, type SettingsPanelId } from "@/routes/settings.tsx";
import AboutSection from "./AboutSection.tsx";
import AccountsCategoriesSection from "./AccountsCategoriesSection.tsx";
import AssistantSection from "./AssistantSection.tsx";
import CoachSection from "./CoachSection.tsx";
import CurrencySection from "./CurrencySection.tsx";
import DevicesSection from "./DevicesSection.tsx";
import ExportImportSection from "./ExportImportSection.tsx";
import LanguageSwitcher from "./LanguageSwitcher.tsx";
import RemindersSection from "./RemindersSection.tsx";
import ThemeChoice from "./ThemeChoice.tsx";
import VoiceSetup from "./VoiceSetup.tsx";

type SectionId = Exclude<SettingsPanelId, "categories">;

/** The sections of Settings, in list order. Each opens alone on its own screen (`?panel=<id>`). */
const SECTIONS: readonly { id: SectionId; icon: LucideIcon; titleKey: string }[] = [
  { id: "accounts", icon: WalletCards, titleKey: "settings.sections.organization.title" },
  { id: "money", icon: Coins, titleKey: "settings.sections.money.title" },
  { id: "reminders", icon: BellRing, titleKey: "settings.sections.reminders.title" },
  { id: "voice", icon: Mic, titleKey: "settings.sections.voice.title" },
  { id: "security", icon: ShieldCheck, titleKey: "settings.sections.security.title" },
  { id: "data", icon: DatabaseBackup, titleKey: "settings.sections.data.title" },
  { id: "tips", icon: Bot, titleKey: "settings.sections.coach.title" },
  { id: "assistant", icon: Sparkles, titleKey: "settings.sections.ai.title" },
  { id: "about", icon: Info, titleKey: "settings.about.title" },
];

function SectionBody({ panel }: { panel: SettingsPanelId }) {
  switch (panel) {
    case "accounts":
    case "categories":
      return <AccountsCategoriesSection key={panel} initialSection={panel} />;
    case "money":
      return <CurrencySection />;
    case "reminders":
      return <RemindersSection />;
    case "voice":
      return <VoiceSetup />;
    case "security":
      return <DevicesSection />;
    case "data":
      return <ExportImportSection />;
    case "tips":
      return <CoachSection />;
    case "assistant":
      return <AssistantSection />;
    case "about":
      return <AboutSection />;
  }
}

/**
 * Settings is a short list: language and appearance inline (one control each), then one row per
 * section. A row opens that section alone, with a way back; nothing else is on the screen
 * (UX audit 2026-10: the former single page held 83 controls).
 */
export default function Settings() {
  const { t } = useTranslation();
  // The route's search type is circular through the lazy component; re-parse like Activity does.
  const rawSearch: unknown = SettingsRoute.useSearch();
  const { panel } = parseSettingsSearch(typeof rawSearch === "object" && rawSearch != null ? rawSearch as Record<string, unknown> : {});

  if (panel != null) {
    const section = SECTIONS.find((candidate) => candidate.id === (panel === "categories" ? "accounts" : panel))!;
    return (
      <main aria-label={t(section.titleKey)} className="app-page">
        <Link to="/settings" search={{}} className="interactive-surface -ml-2 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-muted-foreground -mb-3">
          <ArrowLeft className="h-4 w-4" />
          {t("settings.title")}
        </Link>
        <h1 className="page-title">{t(section.titleKey)}</h1>
        <div className="settings-section motion-enter">
          <SectionBody panel={panel} />
        </div>
      </main>
    );
  }

  return (
    <main aria-label={t("settings.title")} className="app-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("settings.title")}</h1>
        </div>
      </div>

      <section aria-label={t("settings.language.title")} className="motion-enter rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <IconTile icon={Languages} />
            <div>
              <h2 className="font-semibold">{t("settings.language.title")}</h2>
            </div>
          </div>
          <LanguageSwitcher />
        </div>
      </section>

      <section aria-label={t("settings.appearance.title")} className="motion-enter rounded-lg border border-border bg-card p-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] sm:items-center">
          <div className="flex items-center gap-3">
            <IconTile icon={SunMoon} />
            <div>
              <h2 className="font-semibold">{t("settings.appearance.title")}</h2>
            </div>
          </div>
          <ThemeChoice />
        </div>
      </section>

      <nav aria-label={t("settings.sectionsAria")} className="motion-enter overflow-hidden rounded-lg border border-border bg-card">
        <ul className="divide-y divide-border">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <Link to="/settings" search={{ panel: section.id }} className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60">
                <IconTile icon={section.icon} />
                <span className="min-w-0 flex-1 font-semibold">{t(section.titleKey)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
