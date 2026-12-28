import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MORE_LINK } from "@/components/moreLink.ts";
import { operationWhen } from "@/components/Movements/describe.ts";
import MovementRow from "@/components/Movements/MovementRow.tsx";
import MovementSheet from "@/components/Movements/MovementSheet.tsx";
import type { FinancialOperation } from "@/domain/financialOperations.ts";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { RECENT_MOVEMENT_LIMIT, selectRecentMovements } from "./homeSelectors.ts";

/** The last things noted, whatever month is read above. */
export default function RecentMovements({ snapshot, operations }: { snapshot: FinancialStateSnapshot; operations: readonly FinancialOperation[] }) {
  const { t, i18n } = useTranslation();
  const [opened, setOpened] = useState<FinancialOperation | null>(null);
  const movements = selectRecentMovements(operations, { end: snapshot.asOfTimestamp, limit: RECENT_MOVEMENT_LIMIT });
  return (
    <section aria-labelledby="recent-movements-title">
      <h2 id="recent-movements-title" className="mb-1 text-[1.625rem] font-bold leading-tight tracking-tight">{t("dashboard.recentMovements")}</h2>
      {movements.length === 0 ? <p className="py-3 text-muted-foreground">{t("dashboard.noTransactions")}</p> : (
        <ul>
          {movements.map((operation) => (
            <MovementRow
              key={operation.id}
              open
              operation={operation}
              snapshot={snapshot}
              detail={operationWhen(operation, Date.now(), i18n.resolvedLanguage ?? i18n.language, t)}
              onOpen={() => setOpened(operation)}
            />
          ))}
        </ul>
      )}
      <Link to="/operations" className={MORE_LINK}>{t("dashboard.viewAll")}<ChevronRight className="h-5 w-5" aria-hidden="true" /></Link>
      <MovementSheet operation={opened} snapshot={snapshot} onClose={() => setOpened(null)} />
    </section>
  );
}
