import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { List } from "lucide-react";
import { useTranslation } from "react-i18next";
import { operationNature } from "../../components/Movements/describe.ts";
import MovementRow from "../../components/Movements/MovementRow.tsx";
import MovementSheet from "../../components/Movements/MovementSheet.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card } from "../../components/ui/card.tsx";
import { Skeleton } from "../../components/ui/skeleton.tsx";
import type { FinancialOperation } from "../../domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "../../domain/financialState.ts";
import type { OperationsSearch } from "../../routes/operations.tsx";
import { formatDate } from "./format.ts";

/** The first-viewport list: the latest movements, drawn as Activity draws them, so the two always agree. */
export default function RecentMovements({
  snapshot,
  movements,
  loading,
  activityContext,
}: {
  snapshot: FinancialStateSnapshot;
  movements: readonly FinancialOperation[];
  loading: boolean;
  activityContext: OperationsSearch;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<FinancialOperation | null>(null);
  return (
    <section aria-labelledby="recent-movements-title">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="recent-movements-title" className="text-lg font-bold">{t("dashboard.recentMovements")}</h2>
        <Button asChild variant="ghost" className="-mr-3 font-semibold text-ocean-dark">
          <Link to="/operations" search={activityContext}>{t("dashboard.viewAll")}</Link>
        </Button>
      </div>
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-12 w-full" />)}
          </div>
        ) : movements.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <List className="mx-auto h-6 w-6 text-muted-foreground" />
            <p className="mt-2 font-medium">{t("dashboard.noActivityTitle")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("dashboard.noTransactions")}</p>
          </div>
        ) : (
          <ul>
            {movements.map((operation) => (
              <MovementRow
                key={operation.id}
                operation={operation}
                snapshot={snapshot}
                detail={[operationNature(operation, snapshot, t), formatDate(operation.timestamp), ...(operation.kind === "transfer" && operation.note !== "" ? [operation.note] : [])].join(" · ")}
                onOpen={() => setOpened(operation)}
              />
            ))}
          </ul>
        )}
      </Card>
      <MovementSheet operation={opened} snapshot={snapshot} onClose={() => setOpened(null)} />
    </section>
  );
}
