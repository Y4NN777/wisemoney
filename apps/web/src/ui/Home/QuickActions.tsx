import { ArrowDown, ArrowRightLeft, ArrowUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button.tsx";
import { useOpenCaptureSheet } from "@/ui/CaptureSheet/index.tsx";

/** What is done every day is the biggest key. */
export function QuickActions() {
  const { t } = useTranslation();
  const openCapture = useOpenCaptureSheet();
  return (
    <nav aria-label={t("dashboard.quickActions")} className="grid grid-cols-2 gap-3.5 pb-1 [&_svg]:size-5">
      <Button type="button" className="col-span-2 h-auto min-h-16 rounded-lg text-[1.1875rem]" onClick={() => openCapture("transaction", "expense")}>
        <ArrowUp aria-hidden="true" />{t("dashboard.noteExpense")}
      </Button>
      <Button type="button" variant="income" className="h-auto min-h-14 rounded-lg px-2 text-[1.0625rem]" onClick={() => openCapture("transaction", "income")}>
        <ArrowDown aria-hidden="true" />{t("dashboard.addIncome")}
      </Button>
      <Button type="button" variant="transfer" className="h-auto min-h-14 rounded-lg px-2 text-[1.0625rem]" onClick={() => openCapture("transfer")}>
        <ArrowRightLeft aria-hidden="true" />{t("dashboard.makeTransfer")}
      </Button>
    </nav>
  );
}
