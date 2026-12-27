import { Pause, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCoach } from "@/coach/CoachProvider.tsx";
import SettingToggle from "./SettingToggle.tsx";
import { Button } from "@/components/ui/button.tsx";

export default function CoachSection() {
  const { t } = useTranslation();
  const coach = useCoach();
  return (
    <div className="space-y-4">
      <section className="divide-y divide-border rounded-lg border border-border bg-card px-4 [&>*]:py-3">
        <SettingToggle checked={coach.settings.inAppEnabled} label={t("coach.settings.inApp")} help={t("coach.settings.inAppHelp")} onChange={coach.updateInApp} />
        <SettingToggle checked={coach.settings.notificationsEnabled} label={t("coach.settings.notifications")} help={t("coach.settings.notificationsHelp")} onChange={(enabled) => { void coach.updateNotifications(enabled); }} />
        <p className="text-sm text-muted-foreground">{t(`coach.settings.permission.${coach.notificationPermission}`)}</p>
      </section>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={coach.pause}><Pause className="h-4 w-4" />{t("coach.settings.pause")}</Button>
        <Button type="button" variant="outline" onClick={coach.reset}><RotateCcw className="h-4 w-4" />{t("coach.settings.reset")}</Button>
      </div>
      <p className="text-sm text-muted-foreground">{t("coach.settings.privacy")}</p>
    </div>
  );
}
