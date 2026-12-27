import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Download, ListFilter, Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { filterFinancialOperations, groupOperationsByLocalDay, summarizeMonthlyActivity } from "../../analytics/operations.ts";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { CollapsibleCard } from "../../components/ui/collapsible-card.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select.tsx";
import { operationNature } from "../../components/Movements/describe.ts";
import MovementRow from "../../components/Movements/MovementRow.tsx";
import MovementSheet from "../../components/Movements/MovementSheet.tsx";
import type { FinancialOperation } from "../../domain/financialOperations.ts";
import { useFinancialOperations, useFinancialState } from "../../hooks/useFinancialState.ts";
import { categoryDisplayName } from "../../lib/categoryName.ts";
import { formatSignedMoney } from "../../types/money.ts";
import { parseOperationsSearch, Route, type OperationsSearch } from "../../routes/operations.tsx";
import { ACTIVITY_PRESETS, getActivityPresetBounds, type ActivityPreset } from "../../analytics/dateRanges.ts";
import { Skeleton } from "../../components/ui/skeleton.tsx";
import { exportActivityCSV, exportActivityXLSX, type ActivityExportLocale } from "../../exportImport/activity.ts";
import { toast } from "sonner";

const OPERATIONS_PAGE_SIZE = 100;

function localDateInput(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function inputTimestamp(value: string, endOfDay: boolean): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(year, month - 1, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
  return Number.isNaN(date.getTime()) ? undefined : date.getTime();
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function Operations() {
  const { t, i18n } = useTranslation();
  const rawSearch: unknown = Route.useSearch();
  const search = parseOperationsSearch(typeof rawSearch === "object" && rawSearch != null ? rawSearch as Record<string, unknown> : {});
  const navigate = Route.useNavigate();
  const now = Date.now();
  // Without an explicit range the page shows a preset, "month" by default (the 1st to now).
  const preset: ActivityPreset | null = search.start == null && search.end == null ? (search.preset ?? "month") : null;
  const presetBounds = getActivityPresetBounds(preset ?? "month", now);
  const start = search.start ?? presetBounds.start;
  const end = search.end ?? presetBounds.end;
  const snapshotQuery = useFinancialState();
  const operationsQuery = useFinancialOperations();
  const [selected, setSelected] = useState<FinancialOperation | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(OPERATIONS_PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);
  const snapshot = snapshotQuery.data;

  const index = useMemo(() => ({
    accounts: Object.fromEntries((snapshot?.accounts ?? []).map((item) => [item.id, item.name])),
    categories: Object.fromEntries((snapshot?.categories ?? []).map((item) => [item.id, categoryDisplayName(item, t)])),
    goals: Object.fromEntries((snapshot?.goals ?? []).map((item) => [item.id, item.name])),
  }), [snapshot, t]);
  const filtered = useMemo(() => filterFinancialOperations(operationsQuery.data ?? [], {
    query: search.q ?? "",
    kind: search.kind ?? "all",
    accountId: search.accountId ?? "all",
    categoryId: search.categoryId ?? "all",
    start,
    end,
  }, index), [end, index, operationsQuery.data, search.accountId, search.categoryId, search.kind, search.q, start]);
  const contextAccountId = search.accountId ?? null;
  const contextOperations = useMemo(() => (operationsQuery.data ?? []).filter((operation) =>
    operation.timestamp >= start && operation.timestamp <= end &&
    (contextAccountId == null || operation.accountId === contextAccountId || operation.toAccountId === contextAccountId)
  ), [contextAccountId, end, operationsQuery.data, start]);
  useEffect(() => setVisibleLimit(OPERATIONS_PAGE_SIZE), [end, search.accountId, search.categoryId, search.kind, search.q, start]);
  const allGroups = useMemo(() => groupOperationsByLocalDay(filtered), [filtered]);
  const groups = useMemo(() => groupOperationsByLocalDay(filtered.slice(0, visibleLimit)), [filtered, visibleLimit]);
  const selectedAccount = snapshot?.accounts.find((account) => account.id === contextAccountId && account.isActive) ?? null;
  const currency = selectedAccount?.currency ?? snapshot?.baseCurrency ?? "XOF";
  const totals = useMemo(() => summarizeMonthlyActivity({
    operations: contextOperations,
    start,
    end,
    accountId: contextAccountId,
    displayCurrency: currency,
  }), [contextAccountId, contextOperations, currency, end, start]);

  type SearchPatch = Partial<Record<keyof OperationsSearch, string | number | undefined>>;
  const updateSearch = (patch: SearchPatch) => {
    void navigate({ search: (previous: OperationsSearch) => ({ ...previous, ...patch }), replace: true });
  };
  const clearFilters = () => { void navigate({ search: {}, replace: true }); };
  const locale: ActivityExportLocale = i18n.language.toLowerCase().startsWith("fr") ? "fr" : "en";
  const handleExport = async (format: "csv" | "xlsx") => {
    setExporting(format);
    try {
      const context = { operations: contextOperations, start, end, accountId: contextAccountId, locale, accounts: index.accounts, categories: index.categories };
      const blob = format === "csv" ? exportActivityCSV(context) : await exportActivityXLSX(context);
      downloadBlob(blob, `wisemoney-activity-${localDateInput(start)}-${localDateInput(end)}.${format}`);
      toast.success(t("operations.exportSuccess"));
    } catch {
      toast.error(t("operations.exportFailed"));
    } finally {
      setExporting(null);
    }
  };

  if (snapshotQuery.isLoading) {
    return <main className="app-page"><Skeleton className="h-20 w-full" /><Skeleton className="h-96 w-full" /></main>;
  }
  if (snapshotQuery.error != null || snapshot == null) {
    return <main className="app-page"><div className="empty-state"><p className="font-medium text-foreground">{t("operations.loadFailed")}</p><Button className="mt-3" variant="outline" onClick={() => void snapshotQuery.refetch()}>{t("common.retry")}</Button></div></main>;
  }

  return (
    <main aria-label={t("operations.title")} className="app-page">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="page-title">{t("operations.title")}</h1>
        </div>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="sm" disabled={exporting != null} onClick={() => { void handleExport("csv"); }}>
            <Download className="mr-1 h-4 w-4" />CSV
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={exporting != null} onClick={() => { void handleExport("xlsx"); }}>
            <Download className="mr-1 h-4 w-4" />XLSX
          </Button>
        </div>
      </header>

      <div role="tablist" aria-label={t("operations.presetsLabel")} className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted p-1">
        {ACTIVITY_PRESETS.map((candidate) => (
          <button
            key={candidate}
            type="button"
            role="tab"
            aria-selected={preset === candidate}
            onClick={() => updateSearch({ preset: candidate, start: undefined, end: undefined })}
            className={`min-h-11 rounded-md px-2 text-sm font-medium transition-colors ${preset === candidate ? "bg-card font-semibold text-ocean-dark" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t(`operations.presets.${candidate}`)}
          </button>
        ))}
      </div>

      <CollapsibleCard defaultOpen title={t("operations.summary")} contentClassName="p-3 pt-0">
        <div className="divide-y divide-border sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {([
          // Signed as on Home: money in carries "+", money out a minus sign.
          { key: "received", amount: totals.received, tone: totals.received.minorUnits > 0 ? "text-positive" : "text-foreground" },
          { key: "spent", amount: { minorUnits: -totals.spent.minorUnits, currency: totals.spent.currency }, tone: totals.spent.minorUnits > 0 ? "text-negative" : "text-foreground" },
          { key: "difference", amount: totals.difference, tone: "text-foreground" },
        ] as const).map((item) => (
          <div key={item.key} className="flex min-w-0 items-baseline justify-between gap-3 px-1 py-3 sm:block sm:px-3 sm:py-0">
            <p className="text-sm text-muted-foreground">{t(`operations.${item.key}`)}</p>
            <p className={`break-words font-bold tabular-nums sm:mt-1 sm:text-xl ${item.tone}`}>
              {formatSignedMoney(item.amount)}
            </p>
          </div>
        ))}
        </div>
      </CollapsibleCard>
      {totals.isPartial && <p className="border-l-2 border-information bg-information-wash px-3 py-2 text-xs text-muted-foreground">{t("operations.partialSummary", { currencies: totals.missingCurrencies.join(", ") })}</p>}

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.45fr)_auto]">
          <label className="relative">
            <span className="sr-only">{t("operations.search")}</span>
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input value={search.q ?? ""} onChange={(event) => updateSearch({ q: event.target.value || undefined })} placeholder={t("operations.searchPlaceholder")} className="pl-9" />
          </label>
          <Select value={search.accountId ?? "all"} onValueChange={(value) => updateSearch({ accountId: value === "all" ? undefined : value })}>
            <SelectTrigger aria-label={t("operations.account")}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">{t("operations.allAccounts")}</SelectItem>{snapshot.accounts.filter((item) => item.isActive).map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
          </Select>
          <Button type="button" variant={filtersOpen ? "default" : "outline"} onClick={() => setFiltersOpen((value) => !value)}>
            <ListFilter className="mr-1 h-4 w-4" />{t("operations.filters")}
          </Button>
          </div>
          {filtersOpen && <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-4">
          <Select value={search.kind ?? "all"} onValueChange={(value) => updateSearch({ kind: value === "all" ? undefined : value })}>
            <SelectTrigger aria-label={t("operations.type")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("operations.allTypes")}</SelectItem>
              {(["income", "expense", "planned_expense", "transfer", "goal_contribution", "recurring_realisation"] as const).map((kind) => <SelectItem key={kind} value={kind}>{t(`operations.kinds.${kind}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={search.categoryId ?? "all"} onValueChange={(value) => updateSearch({ categoryId: value === "all" ? undefined : value })}>
            <SelectTrigger aria-label={t("operations.category")}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">{t("operations.allCategories")}</SelectItem>{snapshot.categories.map((item) => <SelectItem key={item.id} value={item.id}>{categoryDisplayName(item, t)}</SelectItem>)}</SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            <Input aria-label={t("operations.startDate")} type="date" value={localDateInput(start)} onChange={(event) => updateSearch({ preset: undefined, start: inputTimestamp(event.target.value, false) })} />
            <Input aria-label={t("operations.endDate")} type="date" value={localDateInput(end)} onChange={(event) => updateSearch({ preset: undefined, end: inputTimestamp(event.target.value, true) })} />
          </div>
          <Button type="button" variant="ghost" size="sm" className="justify-start sm:col-span-2 xl:col-span-4" onClick={clearFilters}>
            <X className="mr-1 h-4 w-4" />{t("operations.clearFilters")}
          </Button>
          </div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col items-start justify-between gap-2 pb-3 sm:flex-row sm:items-center">
          <CardTitle className="text-base">{t("operations.results", { count: filtered.length })}</CardTitle>
          <span className="text-xs text-muted-foreground">{t("operations.neutralHelp")}</span>
        </CardHeader>
        <CardContent className="p-0">
          {operationsQuery.isLoading ? (
            <div className="space-y-2 p-4">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-16 w-full" />)}</div>
          ) : operationsQuery.error != null ? (
            <div className="empty-state m-4"><p className="font-medium text-foreground">{t("operations.loadFailed")}</p><Button className="mt-3" variant="outline" onClick={() => void operationsQuery.refetch()}>{t("common.retry")}</Button></div>
          ) : groups.length === 0 ? (
            <div className="empty-state m-4"><CalendarDays className="mx-auto mb-2 h-5 w-5" /><p className="font-medium text-foreground">{t("operations.emptyTitle")}</p><p className="mt-1">{t("operations.emptyBody")}</p></div>
          ) : groups.map((group) => {
            const completeGroup = allGroups.find((candidate) => candidate.day === group.day) ?? group;
            const groupTotals = summarizeMonthlyActivity({ operations: completeGroup.operations, start: 0, end: Number.MAX_SAFE_INTEGER, accountId: contextAccountId, displayCurrency: currency });
            return (
            <section key={group.day} aria-labelledby={`operations-day-${group.day}`}>
              <h2 id={`operations-day-${group.day}`} className="flex flex-wrap items-center justify-between gap-2 border-y border-border bg-accent/45 px-4 py-2 text-xs font-semibold text-muted-foreground first:border-t-0">
                <span>{new Intl.DateTimeFormat(i18n.language, { dateStyle: "full" }).format(new Date(`${group.day}T12:00:00`))}</span>
                <span className="tabular-nums">{t("operations.daySubtotal", { amount: formatSignedMoney(groupTotals.difference) })}</span>
              </h2>
              <ul>{group.operations.map((operation) => {
                const account = snapshot.accounts.find((item) => item.id === operation.accountId)?.name;
                return <MovementRow key={operation.id} operation={operation} snapshot={snapshot} accountId={contextAccountId} detail={[operationNature(operation, snapshot, t), ...(account == null || operation.kind === "transfer" ? [] : [account])].join(" · ")} onOpen={() => setSelected(operation)} />;
              })}</ul>
            </section>
            );
          })}
          {visibleLimit < filtered.length && (
            <div className="border-t border-border p-4 text-center">
              <Button type="button" variant="outline" onClick={() => setVisibleLimit((value) => value + OPERATIONS_PAGE_SIZE)}>
                {t("operations.loadMore", { count: Math.min(OPERATIONS_PAGE_SIZE, filtered.length - visibleLimit) })}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <MovementSheet operation={selected} snapshot={snapshot} accountId={contextAccountId} onClose={() => setSelected(null)} />
    </main>
  );
}
