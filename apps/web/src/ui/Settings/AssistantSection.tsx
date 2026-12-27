import { Link } from "@tanstack/react-router";
import { Bot } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button.tsx";
import BYOKeySection from "./BYOKeySection.tsx";

export default function AssistantSection() {
  const { t } = useTranslation();
  return (
    <>
      <Button asChild variant="outline" className="mb-4 w-full gap-2 sm:w-auto">
        <Link to="/assistant">
          <Bot className="h-4 w-4" />
          {t("settings.sections.ai.openAssistant")}
        </Link>
      </Button>
      <BYOKeySection />
    </>
  );
}
