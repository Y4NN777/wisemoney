import { HelpCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { openHelp } from "../help/navigation.ts";
import { Button } from "./ui/button.tsx";

/** Help, one tap away from the pages outside the app. */
export default function HelpButton() {
  const { t } = useTranslation();
  return (
    <Button type="button" variant="ghost" size="icon" className="h-12 w-12 rounded-[14px] border-2 border-border bg-card shadow-[0_3px_0_var(--border)]" onClick={() => openHelp()} aria-label={t("helpPage.open")}>
      <HelpCircle aria-hidden="true" />
    </Button>
  );
}
