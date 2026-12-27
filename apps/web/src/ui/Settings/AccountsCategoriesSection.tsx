import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinancialState } from "@/hooks/useFinancialState.ts";
import type { ManageSection } from "@/routes/capture.tsx";
import AccountsSection from "./AccountsSection.tsx";
import CategoriesSection from "./CategoriesSection.tsx";

/** One screen, two tabs: accounts and categories. */
export default function AccountsCategoriesSection({ initialSection = "accounts" }: { initialSection?: ManageSection }) {
  const { t } = useTranslation();
  const { data: snapshot } = useFinancialState();
  const [section, setSection] = useState<ManageSection>(initialSection);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-1" role="tablist" aria-label={t("capture.manage.sectionsLabel")}>
        {(["accounts", "categories"] as const).map((candidate) => (
          <button
            key={candidate}
            type="button"
            role="tab"
            aria-selected={section === candidate}
            onClick={() => setSection(candidate)}
            className={`min-h-11 rounded-md px-4 text-sm font-semibold transition-colors ${section === candidate ? "bg-card text-ocean-dark" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t(`capture.manage.${candidate}`)}
          </button>
        ))}
      </div>
      {snapshot != null && (section === "categories" ? <CategoriesSection snapshot={snapshot} /> : <AccountsSection snapshot={snapshot} />)}
    </div>
  );
}
