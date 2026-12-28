import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MORE_LINK } from "@/components/moreLink.ts";

/** The rest of the month, for who wants it. Mounted only while open, so charts cost nothing on first paint. */
export default function HomeFold({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group">
      <summary className={`${MORE_LINK} cursor-pointer list-none`}>
        {t("dashboard.wholeMonth")}
        <ChevronDown className="h-5 w-5 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      {open && <div className="mt-3 space-y-4">{children}</div>}
    </details>
  );
}
