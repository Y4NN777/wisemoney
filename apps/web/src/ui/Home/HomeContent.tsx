import { useMemo, useState, type ReactNode } from "react";
import { monthOf, monthRange, stepMonth } from "@/analytics/dateRanges.ts";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import HareHead from "@/mascot/HareHead.tsx";
import AccountsSheet from "./AccountsSheet.tsx";
import AssistantCard from "./AssistantCard.tsx";
import BalanceHero from "./BalanceHero.tsx";
import HomeFold from "./HomeFold.tsx";
import MonthDetails, { PastMonthDetails } from "./MonthDetails.tsx";
import MonthSpending from "./MonthSpending.tsx";
import { QuickActions } from "./QuickActions.tsx";
import RecentMovements from "./RecentMovements.tsx";
import WiseSays, { WiseLearnHead } from "./WiseSays.tsx";

type HomeContentProps = {
  /** The first steps, while they last: they speak instead of Wise. */
  startGuide: ReactNode;
  snapshot: FinancialStateSnapshot;
  operations: readonly FinancialOperation[];
};

/** All the money now, one word from Wise, what to note, then the month and the last movements. */
export function HomeContent({ startGuide, snapshot, operations }: HomeContentProps) {
  const [month, setMonth] = useState(() => monthOf(Date.now()));
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [attentionRevision, setAttentionRevision] = useState(0);
  const current = monthOf(snapshot.asOfTimestamp);
  const isCurrent = month.year === current.year && month.month === current.month;
  const range = useMemo(() => monthRange(month, snapshot.asOfTimestamp), [month, snapshot.asOfTimestamp]);
  const previousRange = useMemo(() => monthRange(stepMonth(month, -1), snapshot.asOfTimestamp), [month, snapshot.asOfTimestamp]);
  const details = { operations, range, attentionRevision, onAttentionChange: () => setAttentionRevision((value) => value + 1) };

  return (
    <div className="pb-6">
      <BalanceHero snapshot={snapshot} operations={operations} onOpenAccounts={() => setAccountsOpen(true)} />
      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-9 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="space-y-9">
          {startGuide ?? <WiseSays snapshot={snapshot} attentionRevision={attentionRevision} onAttentionChange={details.onAttentionChange} />}
          <QuickActions />
          {startGuide != null && <div className="flex"><WiseLearnHead><HareHead /></WiseLearnHead></div>}
        </div>
        <div className="space-y-11">
          <MonthSpending snapshot={snapshot} operations={operations} month={month} range={range} onMonthChange={setMonth}>
            <HomeFold>
              {isCurrent
                ? <MonthDetails {...details} snapshot={snapshot} previousRange={previousRange} />
                : <PastMonthDetails key={`${month.year}-${month.month}`} {...details} month={month} />}
            </HomeFold>
          </MonthSpending>
          <RecentMovements snapshot={snapshot} operations={operations} />
          <AssistantCard />
        </div>
      </div>
      <AccountsSheet open={accountsOpen} snapshot={snapshot} onClose={() => setAccountsOpen(false)} />
    </div>
  );
}
