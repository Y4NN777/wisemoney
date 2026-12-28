import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button.tsx";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { getAICapability } from "@/lib/capabilities.ts";
import { requestInsight, type AIResult } from "@/pillars/intelligence/index.ts";
import { useMasterKey } from "@/vault/masterKeyContext.ts";
import { SECTION_TITLE } from "./PlanRows.tsx";

/** The month read by the person's own AI provider, when they have set one up, and only when they ask. */
export default function Insight({ snapshot }: { snapshot: FinancialStateSnapshot }) {
  const { t } = useTranslation();
  const masterKey = useMasterKey();
  const [available, setAvailable] = useState(false);
  const [result, setResult] = useState<AIResult | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    let active = true;
    void getAICapability().then((capability) => { if (active) setAvailable(capability.available); }).catch(() => undefined);
    return () => { active = false; };
  }, [masterKey]);
  if (!available && result == null) return null;

  const ask = async () => {
    setAsking(true);
    try {
      setResult(await requestInsight("insight", snapshot, masterKey));
    } catch {
      setResult({ unavailable: true, taskType: "reasoning", message: t("dashboard.insightLoadFailed") });
    } finally {
      setAsking(false);
    }
  };
  return (
    <section aria-labelledby="month-insight">
      <h2 id="month-insight" className={SECTION_TITLE}>{t("dashboard.aiInsight")}</h2>
      {result == null
        ? <Button type="button" variant="outline" className="mt-2" onClick={() => { void ask(); }} disabled={asking}>{asking ? t("dashboard.analyzing") : t("dashboard.analyzePeriod")}</Button>
        : "unavailable" in result
          ? <p className="text-muted-foreground">{result.message}</p>
          : <><p className="leading-relaxed">{result.text}</p><p className="mt-2 text-sm text-muted-foreground">{t("dashboard.viaProvider", { provider: result.provider })}</p></>}
    </section>
  );
}
