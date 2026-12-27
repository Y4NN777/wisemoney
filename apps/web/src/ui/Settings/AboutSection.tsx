import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button.tsx";
import { useInstallAction } from "@/hooks/useInstallAction.ts";
import { openUpdates } from "@/releases/navigation.ts";
import { PRODUCT_VERSION } from "@/releases/releaseNotes.ts";

export default function AboutSection() {
  const { t } = useTranslation();
  const install = useInstallAction();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("settings.about.version", { version: PRODUCT_VERSION })}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        {!install.installed && (
          <Button type="button" variant="outline" className="gap-2" onClick={install.run}>
            <Download className="h-4 w-4" />
            {t("settings.about.install")}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => openUpdates(PRODUCT_VERSION)}>
          {t("settings.about.action")}
        </Button>
      </div>
    </div>
  );
}
