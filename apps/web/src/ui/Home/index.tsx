import { useRef, useState, useEffect } from "react";
import { useFinancialOperations, useFinancialState, useHasAnyMoneyMovement, useHistoricalState } from "@/hooks/useFinancialState.ts";
import { Card, CardContent, CardHeader } from "@/components/ui/card.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useTranslation } from "react-i18next";
import { getHomeMode } from "./homeMode.ts";
import { useOpenCaptureSheet } from "@/ui/CaptureSheet/index.tsx";
import StartGuide from "@/ui/FirstSession/StartGuide.tsx";
import { useFirstSessionState, useUpdateFirstSession } from "@/firstSession/useFirstSession.ts";
import { selectGuide, type Guide, type GuideStep } from "@/firstSession/firstSession.ts";
import { homeNudge } from "./homeNudge.ts";
import AppFaultPanel from "@/errors/AppFaultPanel.tsx";
import { classifyAppError } from "@/errors/diagnostics.ts";
import { FirstTransactionHome } from "./FirstTransactionHome.tsx";
import { HomeHeader } from "./HomeHeader.tsx";
import HareTip from "./HareTip.tsx";
import HareNudge, { isSpoken } from "./HareNudge.tsx";
import { HomeContent } from "./HomeContent.tsx";

// ── Summary card sub-component ───────────────────────────────────────────

// ── Export default ────────────────────────────────────────────────────────
export default function Home() {
  const { t, i18n } = useTranslation();
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const isCurrent = selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1;

  const currentQuery = useFinancialState();
  const hasMovementQuery = useHasAnyMoneyMovement();
  const firstSessionQuery = useFirstSessionState();
  const updateFirstSession = useUpdateFirstSession();
  // Kept after it is stored as over, so the last step is seen done before the guide goes away.
  const [finishedGuide, setFinishedGuide] = useState<Guide | null>(null);
  const lastGuideStep = useRef<GuideStep | null | undefined>(undefined);
  const defaultAccountNames = [...new Set([...i18n.languages.map((language) => t("captureSheet.cashName", { lng: language })), "Cash", "Espèces"])];
  const operationsQuery = useFinancialOperations({ enabled: hasMovementQuery.data === true });
  const openCaptureSheet = useOpenCaptureSheet();
  const historicalQuery = useHistoricalState(selectedYear, selectedMonth);

  const { data: snapshot, isLoading, error } = isCurrent ? currentQuery : historicalQuery;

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

  const goPrev = () => {
    if (selectedMonth === 1) {
      setSelectedYear((y) => y - 1);
      setSelectedMonth(12);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (selectedMonth === 12) {
      setSelectedYear((y) => y + 1);
      setSelectedMonth(1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const goCurrent = () => {
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth() + 1);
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

  if (isLoading) {
    return (
      <main aria-label={t("dashboard.title")} className="app-page">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-3 lg:grid-cols-[minmax(18rem,0.85fr)_minmax(0,1.65fr)]">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
        <Card>
          <CardHeader><Skeleton className="h-5 w-32" /></CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </CardContent>
        </Card>
      </main>
    );
  }

  if (error != null || snapshot == null) {
    return (
      <main aria-label={t("dashboard.title")} className="app-page flex min-h-[60vh] items-center justify-center">
        <AppFaultPanel
          faultCode={classifyAppError(error, "dashboard_load")}
          surfaceId="dashboard"
          onRetry={() => { void historicalQuery.refetch(); }}
        />
      </main>
    );
  }

  const effectiveSelectedAccountId = selectedAccountId === "all" || snapshot.accounts.some(
    (account) => account.id === selectedAccountId && account.isActive,
  ) ? selectedAccountId : "all";

  const nudge = isCurrent && startGuide == null ? homeNudge(currentQuery.data, operationsQuery.data ?? [], Date.now()) : null;

  return (
    <main aria-label={t("dashboard.title")} className="app-page">
      <HomeContent
        header={(
          <HomeHeader
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            isCurrent={isCurrent}
            onPrevious={goPrev}
            onNext={goNext}
            onCurrent={goCurrent}
            accounts={currentQuery.data.accounts.filter((account) => account.isActive)}
            selectedAccountId={effectiveSelectedAccountId}
            onAccountChange={setSelectedAccountId}
            nudge={nudge}
            onAddMovement={() => openCaptureSheet("transaction", "expense")}
          />
        )}
        lead={(
          <>
            {/* One thing asks for attention at a time. */}
            {startGuide ?? (isSpoken(nudge) ? <HareNudge nudge={nudge} /> : isCurrent && <HareTip snapshot={currentQuery.data} />)}
          </>
        )}
        guiding={startGuide != null}
        snapshot={snapshot}
        canMutate={isCurrent}
        selectedAccountId={effectiveSelectedAccountId}
        operations={operationsQuery.data ?? []}
        operationsLoading={operationsQuery.isLoading}
      />
    </main>
  );
}
