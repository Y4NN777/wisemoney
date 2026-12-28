import { useRef, useState, useEffect } from "react";
import { useFinancialOperations, useFinancialState, useHasAnyMoneyMovement } from "@/hooks/useFinancialState.ts";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useTranslation } from "react-i18next";
import { getHomeMode } from "./homeMode.ts";
import StartGuide from "@/ui/FirstSession/StartGuide.tsx";
import { useFirstSessionState, useUpdateFirstSession } from "@/firstSession/useFirstSession.ts";
import { selectGuide, type Guide, type GuideStep } from "@/firstSession/firstSession.ts";
import AppFaultPanel from "@/errors/AppFaultPanel.tsx";
import { classifyAppError } from "@/errors/diagnostics.ts";
import { FirstTransactionHome } from "./FirstTransactionHome.tsx";
import { HomeContent } from "./HomeContent.tsx";

export default function Home() {
  const { t, i18n } = useTranslation();
  const currentQuery = useFinancialState();
  const hasMovementQuery = useHasAnyMoneyMovement();
  const firstSessionQuery = useFirstSessionState();
  const updateFirstSession = useUpdateFirstSession();
  // Kept after it is stored as over, so the last step is seen done before the guide goes away.
  const [finishedGuide, setFinishedGuide] = useState<Guide | null>(null);
  const lastGuideStep = useRef<GuideStep | null | undefined>(undefined);
  const defaultAccountNames = [...new Set([...i18n.languages.map((language) => t("captureSheet.cashName", { lng: language })), "Cash", "Espèces"])];
  const operationsQuery = useFinancialOperations({ enabled: hasMovementQuery.data === true });

  const guide = currentQuery.data == null || hasMovementQuery.data == null || firstSessionQuery.isLoading ? null : selectGuide({
    snapshot: currentQuery.data,
    hasMovement: hasMovementQuery.data,
    state: firstSessionQuery.data ?? null,
    defaultAccountNames,
  });
  const guideFinished = guide != null && guide.next == null;
  const storeGuide = updateFirstSession.mutate;
  useEffect(() => {
    if (!guideFinished) return;
    setFinishedGuide(guide);
    storeGuide({ completed: true });
    // Only the moment it becomes finished counts; the guide itself is a new object at each render.
  }, [guideFinished, storeGuide]);
  const closeGuide = () => {
    if (guide != null) storeGuide({ completed: true, planLater: !guide.done.plan });
    setFinishedGuide(null);
  };

  if (currentQuery.isLoading || hasMovementQuery.isLoading || operationsQuery.isLoading) {
    return (
      <main aria-label={t("dashboard.title")} className="app-page">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </main>
    );
  }

  if (currentQuery.error != null || operationsQuery.error != null || currentQuery.data == null) {
    const loadError = currentQuery.error ?? operationsQuery.error;
    return (
      <main aria-label={t("dashboard.title")} className="app-page flex min-h-[60vh] items-center justify-center">
        <AppFaultPanel
          faultCode={classifyAppError(loadError, "dashboard_load")}
          surfaceId="dashboard"
          onRetry={() => { void Promise.all([currentQuery.refetch(), operationsQuery.refetch()]); }}
        />
      </main>
    );
  }

  const activeAccountCount = currentQuery.data.accounts.filter((account) => account.isActive).length;
  if (firstSessionQuery.isLoading) return null;
  const shownGuide = guide ?? finishedGuide;
  const startGuide = shownGuide == null ? null : (
    <StartGuide guide={shownGuide} snapshot={currentQuery.data} defaultAccountNames={defaultAccountNames} lastStep={lastGuideStep} asPage={hasMovementQuery.data !== true} onClose={closeGuide} />
  );
  if (startGuide != null && hasMovementQuery.data !== true) return <main aria-label={t("dashboard.title")} className="app-page">{startGuide}</main>;
  const homeMode = getHomeMode(hasMovementQuery.data === true);
  if (homeMode === "first-transaction") {
    return <FirstTransactionHome snapshot={currentQuery.data} accountCount={activeAccountCount} />;
  }

  return (
    <main aria-label={t("dashboard.title")}>
      <HomeContent startGuide={startGuide} snapshot={currentQuery.data} operations={operationsQuery.data ?? []} />
    </main>
  );
}
