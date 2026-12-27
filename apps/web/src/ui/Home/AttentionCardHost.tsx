import AttentionCard from "./AttentionCard.tsx";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";

/** Home shows at most one attention card; the rest opens from it. */
export default function AttentionCardHost({ snapshot }: { snapshot: FinancialStateSnapshot }) {
  return <AttentionCard snapshot={snapshot} limit={1} />;
}
