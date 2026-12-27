import { Link } from "@tanstack/react-router";
import { ChevronRight, GraduationCap } from "lucide-react";
import { useTranslation } from "react-i18next";
import IconTile from "@/components/IconTile.tsx";

/** Home entry to WiseLearn. Always present: the tutor needs a connection, not a configured provider. */
export default function LearnCard() {
  const { t } = useTranslation();
  return (
    <Link
      to="/learn"
      className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 font-semibold transition-colors hover:bg-accent/60"
    >
      <IconTile icon={GraduationCap} />
      <span className="min-w-0 flex-1">{t("learnCard.title")}</span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
