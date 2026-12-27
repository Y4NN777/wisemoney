import { BellRing, CalendarPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ReminderSettings, ReminderType } from "../reminders/index.ts";
import { Button } from "./ui/button.tsx";
import SettingToggle from "./SettingToggle.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select.tsx";

export type NotificationPermissionState = NotificationPermission | "unsupported";

type ReminderSettingsSectionProps = {
  settings: ReminderSettings;
  permission: NotificationPermissionState;
  onChange: (settings: ReminderSettings) => void;
  onRequestPermission: () => Promise<void>;
  onTestNotification: () => Promise<void>;
  onExportWeeklyCalendar: () => void;
};

const DATED_TYPES: ReminderType[] = ["planned_expense", "recurring_item", "debt_due", "receivable_due"];

const LEAD_DAY_CHOICES = [0, 1, 3, 7] as const;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function Choice({ pressed, label, onToggle }: { pressed: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      className={`min-h-11 rounded-full border px-4 text-sm font-medium transition-colors ${pressed ? "border-ocean-primary bg-ocean-wash text-ocean-dark" : "border-input bg-card hover:bg-accent/60"}`}
    >
      {label}
    </button>
  );
}

/** Adds or removes one value; the last one stays, since a reminder with no moment would never fire. */
export function toggleValue<T extends number>(values: readonly T[], value: T): T[] {
  if (!values.includes(value)) return [...values, value].sort((left, right) => left - right);
  return values.length === 1 ? [...values] : values.filter((candidate) => candidate !== value);
}

export default function ReminderSettingsSection({
  settings,
  permission,
  onChange,
  onRequestPermission,
  onTestNotification,
  onExportWeeklyCalendar,
}: ReminderSettingsSectionProps) {
  const { t } = useTranslation();

  const updateType = (type: ReminderType, patch: Partial<ReminderSettings["types"][ReminderType]>) => {
    onChange({
      ...settings,
      types: {
        ...settings.types,
        [type]: { ...settings.types[type], ...patch },
      },
    });
  };

  return (
    <div className="space-y-4">
      <section className="divide-y divide-border rounded-lg border border-border bg-card px-4 [&>*]:py-3">
        <SettingToggle
          checked={settings.enabled}
          label={t("reminders.settings.enable")}
          help={t("reminders.settings.privacy")}
          onChange={(enabled) => onChange({ ...settings, enabled })}
        />
        <SettingToggle
          checked={settings.foregroundSound}
          label={t("reminders.settings.foregroundSound")}
          onChange={(foregroundSound) => onChange({ ...settings, foregroundSound })}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{t(`reminders.settings.permission.${permission}`)}</p>
          {permission === "default" && (
            <Button type="button" onClick={() => void onRequestPermission()}>
              <BellRing className="h-4 w-4" />
              {t("reminders.settings.allowSystem")}
            </Button>
          )}
        </div>
      </section>

      <section aria-label={t("reminders.settings.typesTitle")} className="divide-y divide-border rounded-lg border border-border bg-card">
        {(Object.keys(settings.types) as ReminderType[]).map((type) => (
          <div key={type} className="space-y-3 px-4 py-3">
            <SettingToggle
              checked={settings.types[type].enabled}
              label={t(`reminders.types.${type}`)}
              onChange={(enabled) => updateType(type, { enabled })}
            />
            {settings.types[type].enabled && DATED_TYPES.includes(type) && (
              <div role="group" aria-label={t("reminders.settings.leadDaysFor", { type: t(`reminders.types.${type}`) })} className="flex flex-wrap gap-2">
                {[...new Set([...LEAD_DAY_CHOICES, ...settings.types[type].leadDays])].sort((left, right) => left - right).map((day) => (
                  <Choice
                    key={day}
                    pressed={settings.types[type].leadDays.includes(day)}
                    label={day === 0 ? t("reminders.settings.sameDay") : t("reminders.settings.daysBefore", { count: day })}
                    onToggle={() => updateType(type, { leadDays: toggleValue(settings.types[type].leadDays, day).reverse() })}
                  />
                ))}
              </div>
            )}
            {settings.types[type].enabled && type === "budget_threshold" && (
              <div role="group" aria-label={t("reminders.settings.thresholds")} className="flex flex-wrap gap-2">
                {([70, 90, 100] as const).map((threshold) => (
                  <Choice
                    key={threshold}
                    pressed={settings.budgetThresholds.includes(threshold)}
                    label={`${threshold} %`}
                    onToggle={() => onChange({ ...settings, budgetThresholds: toggleValue(settings.budgetThresholds, threshold) })}
                  />
                ))}
              </div>
            )}
            {settings.types[type].enabled && type === "weekly_review" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={String(settings.weeklyReview.weekday)}
                    onValueChange={(value) => onChange({ ...settings, weeklyReview: { ...settings.weeklyReview, weekday: Number(value) } })}
                  >
                    <SelectTrigger aria-label={t("reminders.settings.weekday")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 0].map((weekday) => (
                        <SelectItem key={weekday} value={String(weekday)}>{t(`reminders.settings.weekdays.${weekday}`)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={String(settings.weeklyReview.hour)}
                    onValueChange={(value) => onChange({ ...settings, weeklyReview: { ...settings.weeklyReview, hour: Number(value) } })}
                  >
                    <SelectTrigger aria-label={t("reminders.settings.hour")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {HOURS.map((hour) => (
                        <SelectItem key={hour} value={String(hour)}>{`${String(hour).padStart(2, "0")}:00`}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="button" variant="outline" onClick={onExportWeeklyCalendar}>
                  <CalendarPlus className="h-4 w-4" />
                  {t("reminders.settings.exportCalendar")}
                </Button>
              </>
            )}
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={permission !== "granted" && !settings.foregroundSound} onClick={() => void onTestNotification()}>
          <BellRing className="h-4 w-4" />
          {t("reminders.settings.testFeedback")}
        </Button>
        <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">{t("reminders.settings.bestEffort")}</p>
      </div>
    </div>
  );
}
