import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { selectAvailableAfterCommitments } from "../../analytics/dashboard.ts";
import type { FinancialStateSnapshot } from "../../domain/financialState.ts";
import { formatMoney } from "./format.ts";

/** Three balances fit on one line of a phone; the others are one tap away. */
const SHOWN_ACCOUNTS = 3;
/** Beyond this many characters, the amount drops one size to stay on one line. */
const LONG_AMOUNT = 13;

type BalanceHeroProps = {
  /** Greeting and period controls, on the same ground as the balance. */
  header: ReactNode;
  snapshot: FinancialStateSnapshot;
  isCurrentPeriod: boolean;
  /** The one account shown, or null for all of them. */
  accountName: string | null;
};

/** The balance is the one loud thing on Home: it opens the page, from one edge of the window to the other. */
export default function BalanceHero({ header, snapshot, isCurrentPeriod, accountName }: BalanceHeroProps) {
  const { t, i18n } = useTranslation();
  const { totalBalance, periodExpenses } = snapshot;
  const month = new Date(snapshot.periodStart).toLocaleDateString(i18n.resolvedLanguage ?? i18n.language, { month: "long" });
  const balance = formatMoney(totalBalance.minorUnits, totalBalance.currency);
  const afterCommitments = accountName == null ? selectAvailableAfterCommitments(snapshot) : null;
  const accounts = accountName == null ? snapshot.accounts.filter((account) => account.isActive) : [];

  return (
    <div className="home-hero -mt-4 pb-8 pt-3 text-white md:-mt-6 md:pb-10 md:pt-5">
      {header}
      <section aria-label={t("dashboard.balanceSummary")} className="mt-4 md:mt-6">
        <h2 className="text-base font-normal text-white/90">{t(isCurrentPeriod ? "dashboard.availableToday" : "dashboard.balanceAtPeriodEnd")}</h2>
        <p className={`break-words font-bold leading-[1.05] tracking-tight tabular-nums ${balance.length > LONG_AMOUNT ? "text-[clamp(2rem,9vw,3.5rem)]" : "text-[clamp(2.625rem,12vw,4.25rem)]"}`}>{balance}</p>
        <p className="mt-1 text-white/90">{t("dashboard.spentIn", { amount: formatMoney(periodExpenses.minorUnits, periodExpenses.currency), month })}</p>
        {afterCommitments != null && afterCommitments.minorUnits !== totalBalance.minorUnits && (
          <p className="mt-1 text-sm text-white/90">{t("dashboard.afterCommitments")} <span className="font-semibold tabular-nums">{formatMoney(afterCommitments.minorUnits, afterCommitments.currency)}</span></p>
        )}
        <div className="mt-4 max-w-xl border-t border-white/30 pt-3">
          {accountName != null && <p className="text-sm">{accountName}</p>}
          {accounts.length > 0 && (
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(6.25rem,1fr))] gap-x-4 gap-y-2">
              {accounts.slice(0, SHOWN_ACCOUNTS).map((account) => (
                <li key={account.id} className="min-w-0">
                  <p className="truncate text-sm text-white/90">{account.name}</p>
                  <p className="break-words text-[0.9375rem] font-bold tabular-nums">{formatMoney(account.balance.minorUnits, account.balance.currency)}</p>
                </li>
              ))}
            </ul>
          )}
          <Link to="/settings" search={{ panel: "accounts" }} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
            {t("dashboard.manageAccounts")}
          </Link>
        </div>
      </section>
    </div>
  );
}
