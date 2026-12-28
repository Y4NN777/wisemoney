import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { selectAccountDistribution, selectAvailableAfterCommitments } from "@/analytics/dashboard.ts";
import BottomSheet from "@/components/BottomSheet.tsx";
import IconTile from "@/components/IconTile.tsx";
import { categoryColor } from "@/components/categoryColor.ts";
import Meter from "@/components/Meter.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { accountIcon } from "@/lib/accountIcon.ts";
import { formatMoney } from "@/money/money.ts";

type AccountsSheetProps = { open: boolean; snapshot: FinancialStateSnapshot; onClose: () => void };

/** Where the money is. Touching an account opens its own page. */
export default function AccountsSheet({ open, snapshot, onClose }: AccountsSheetProps) {
  const { t } = useTranslation();
  // Only between accounts of one currency; otherwise there is nothing fair to compare.
  const distribution = selectAccountDistribution(snapshot);
  const shares = new Map(distribution.length > 1 ? distribution.map((item) => [item.accountId, item.share]) : []);
  const afterPayments = selectAvailableAfterCommitments(snapshot);
  return (
    <BottomSheet open={open} title={t("dashboard.whereMoneyIs")} onClose={onClose}>
      <ul className="space-y-2.5">
        {snapshot.accounts.filter((account) => account.isActive).map((account) => (
          <li key={account.id}>
            <Link to="/accounts/$accountId" params={{ accountId: account.id }} className="block rounded-lg border-2 border-border bg-card px-4 py-3 transition-colors hover:bg-accent/60">
              <span className="flex items-center gap-3">
              <IconTile icon={accountIcon(account.type)} />
              <span className="min-w-0 flex-1 break-words text-[1.0625rem] font-semibold leading-tight">{account.name}</span>
              <span className="max-w-[55%] break-words text-right font-bold tabular-nums">{formatMoney(account.balance)}</span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </span>
              {shares.get(account.id) != null && <span className="mt-2.5 block"><Meter percentage={shares.get(account.id) ?? 0} fill={categoryColor(0)} /></span>}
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
