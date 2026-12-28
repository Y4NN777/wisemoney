import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { selectAvailableAfterCommitments } from "@/analytics/dashboard.ts";
import BottomSheet from "@/components/BottomSheet.tsx";
import IconTile from "@/components/IconTile.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { accountIcon } from "@/lib/accountIcon.ts";
import { formatMoney } from "@/money/money.ts";

type AccountsSheetProps = { open: boolean; snapshot: FinancialStateSnapshot; onClose: () => void };

/** Where the money is. Touching an account opens its own page. */
export default function AccountsSheet({ open, snapshot, onClose }: AccountsSheetProps) {
  const { t } = useTranslation();
  const afterPayments = selectAvailableAfterCommitments(snapshot);
  return (
    <BottomSheet open={open} title={t("dashboard.whereMoneyIs")} onClose={onClose}>
      <ul className="space-y-2.5">
        {snapshot.accounts.filter((account) => account.isActive).map((account) => (
          <li key={account.id}>
            <Link to="/accounts/$accountId" params={{ accountId: account.id }} className="flex min-h-17 items-center gap-3 rounded-lg border-2 border-border bg-card px-4 py-2 transition-colors hover:bg-accent/60">
              <IconTile icon={accountIcon(account.type)} />
              <span className="min-w-0 flex-1 break-words text-[1.0625rem] font-semibold leading-tight">{account.name}</span>
              <span className="max-w-[55%] break-words text-right font-bold tabular-nums">{formatMoney(account.balance)}</span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {afterPayments != null && afterPayments.minorUnits !== snapshot.totalBalance.minorUnits && (
        <p className="flex flex-wrap justify-between gap-x-3 px-1"><span className="text-muted-foreground">{t("dashboard.afterPayments")}</span><b className="tabular-nums">{formatMoney(afterPayments)}</b></p>
      )}
      <Button asChild variant="outline"><Link to="/settings" search={{ panel: "accounts" }}>{t("dashboard.manageAccounts")}</Link></Button>
    </BottomSheet>
  );
}
