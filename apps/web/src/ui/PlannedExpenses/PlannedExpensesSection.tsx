import { useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { currencyDisplay } from "@/types/currencyNames.ts";
import { CalendarPlus, CheckCircle2, ListTodo, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import IconTile from "@/components/IconTile.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import type {
  FinancialStateSnapshot, PlannedExpensePriority, PlannedExpenseState,
} from "@/domain/financialState.ts";
import {
  useCancelPlannedExpense, useCompletePlannedExpense, useCreatePlannedExpense,
  useUpdatePlannedExpense,
} from "@/hooks/useFinancialState.ts";
import { categoryIcon } from "@/lib/categoryIcon.ts";
import { orderCategoriesForDirection } from "@/domain/captureOrdering.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";
import { actionFailureMessage, hasValidationMessage } from "@/lib/actionFailure.ts";
import { REFUSAL } from "@/pillars/state/index.ts";
import { formatLocalDateInput, parseLocalDateInput } from "@/lib/localDate.ts";
import { currencyFractionDigits, formatMoney, parseMajorUnits, amountPlaceholder } from "@/types/money.ts";
import { createReminderCalendar, downloadCalendarExport } from "@/calendar/ics.ts";
import { useReminders } from "@/reminders/ReminderProvider.tsx";

const PRIORITIES: PlannedExpensePriority[] = ["high", "medium", "low"];
const PRIORITY_RANK: Record<PlannedExpensePriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function sortPlannedExpenses(items: readonly PlannedExpenseState[]): PlannedExpenseState[] {
  return [...items].sort((left, right) =>
    PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority] ||
    (left.dueDate == null ? 1 : right.dueDate == null ? -1 : left.dueDate - right.dueDate) ||
    left.createdAt - right.createdAt ||
    left.id.localeCompare(right.id)
  );
}

export function compatibleAccountIds(
  accounts: FinancialStateSnapshot["accounts"],
  currency: string,
): string[] {
  return accounts
    .filter((account) => account.isActive && account.currency === currency)
    .map((account) => account.id);
}

type ExpenseDraft = {
  label: string;
  amount: string;
  currency: string;
  categoryId: string;
  priority: PlannedExpensePriority;
  dueDate: string;
  note: string;
};

type DraftErrors = Partial<Record<keyof ExpenseDraft, string>> & { form?: string };

function newDraft(snapshot: FinancialStateSnapshot): ExpenseDraft {
  return {
    label: "",
    amount: "",
    currency: snapshot.baseCurrency,
    categoryId: "",
    priority: "medium",
    dueDate: "",
    note: "",
  };
}

function editDraft(item: PlannedExpenseState): ExpenseDraft {
  return {
    label: item.label,
    amount: String(item.estimatedAmount.minorUnits / 10 ** currencyFractionDigits(item.estimatedAmount.currency)),
    currency: item.estimatedAmount.currency,
    categoryId: item.categoryId,
    priority: item.priority,
    dueDate: item.dueDate == null ? "" : formatLocalDateInput(new Date(item.dueDate)),
    note: item.note,
  };
}

function ExpenseFields({
  draft,
  errors,
  categories,
  currencies,
  onChange,
}: {
  draft: ExpenseDraft;
  errors: DraftErrors;
  categories: FinancialStateSnapshot["categories"];
  currencies: string[];
  onChange: (patch: Partial<ExpenseDraft>) => void;
}) {
  const { t, i18n } = useTranslation();
  const fieldError = (field: keyof ExpenseDraft) => errors[field] == null ? undefined : `${field}-error`;

  return (
    <div className="grid gap-4 pt-2 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="planned-label">{t("capture.plannedExpenses.fields.label")}</Label>
        <Input id="planned-label" value={draft.label} onChange={(event) => onChange({ label: event.target.value })}
          aria-invalid={errors.label != null} aria-describedby={fieldError("label")} autoFocus required />
        {errors.label != null && <p id="label-error" role="alert" className="text-sm text-destructive">{errors.label}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="planned-amount">{t("capture.plannedExpenses.fields.estimatedAmount")}</Label>
        <Input id="planned-amount" type="text" inputMode="decimal" placeholder={amountPlaceholder(draft.currency)} value={draft.amount}
          onChange={(event) => onChange({ amount: event.target.value })}
          aria-invalid={errors.amount != null} aria-describedby={fieldError("amount")} required />
        {errors.amount != null && <p id="amount-error" role="alert" className="text-sm text-destructive">{errors.amount}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="planned-currency">{t("capture.plannedExpenses.fields.currency")}</Label>
        <Select value={draft.currency} onValueChange={(currency) => onChange({ currency })}>
          <SelectTrigger id="planned-currency"><SelectValue /></SelectTrigger>
          <SelectContent>{currencies.map((currency) => <SelectItem key={currency} value={currency}>{currencyDisplay(currency, i18n.resolvedLanguage ?? i18n.language)}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="planned-category">{t("capture.plannedExpenses.fields.category")}</Label>
        <Select value={draft.categoryId} onValueChange={(categoryId) => onChange({ categoryId })}>
          <SelectTrigger id="planned-category" aria-invalid={errors.categoryId != null} aria-describedby={fieldError("categoryId")}>
            <SelectValue placeholder={t("capture.plannedExpenses.fields.selectCategory")} />
          </SelectTrigger>
          <SelectContent>{categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>{categoryDisplayName(category, t)}</SelectItem>
          ))}</SelectContent>
        </Select>
        {errors.categoryId != null && <p id="categoryId-error" role="alert" className="text-sm text-destructive">{errors.categoryId}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="planned-priority">{t("capture.plannedExpenses.fields.priority")}</Label>
        <Select value={draft.priority} onValueChange={(priority) => onChange({ priority: priority as PlannedExpensePriority })}>
          <SelectTrigger id="planned-priority"><SelectValue /></SelectTrigger>
          <SelectContent>{PRIORITIES.map((priority) => (
            <SelectItem key={priority} value={priority}>{t(`capture.plannedExpenses.priorities.${priority}`)}</SelectItem>
          ))}</SelectContent>
        </Select>
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="planned-due-date">{t("capture.plannedExpenses.fields.dueDate")}</Label>
        <Input id="planned-due-date" type="date" value={draft.dueDate} onChange={(event) => onChange({ dueDate: event.target.value })}
          aria-invalid={errors.dueDate != null} aria-describedby={fieldError("dueDate")} />
        {errors.dueDate != null && <p id="dueDate-error" role="alert" className="text-sm text-destructive">{errors.dueDate}</p>}
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="planned-note">{t("capture.plannedExpenses.fields.note")}</Label>
        <textarea id="planned-note" value={draft.note} onChange={(event) => onChange({ note: event.target.value })}
          className="min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-base focus:border-primary sm:text-sm" />
      </div>
    </div>
  );
}

function validateDraft(draft: ExpenseDraft, t: (key: string) => string): {
  errors: DraftErrors;
  amount: number | null;
  dueDate: number | null;
} {
  const errors: DraftErrors = {};
  const amount = parseMajorUnits(draft.amount, draft.currency);
  const dueDate = draft.dueDate === "" ? null : parseLocalDateInput(draft.dueDate);
  if (draft.label.trim() === "") errors.label = t("capture.plannedExpenses.errors.labelRequired");
  if (amount == null || amount <= 0) errors.amount = t("capture.plannedExpenses.errors.positiveAmount");
  if (draft.categoryId === "") errors.categoryId = t("capture.plannedExpenses.errors.categoryRequired");
  if (draft.dueDate !== "" && dueDate == null) errors.dueDate = t("capture.plannedExpenses.errors.invalidDate");
  return { errors, amount, dueDate };
}

export function PlannedExpensesSection({
  snapshot,
  onOpenAccounts,
}: {
  snapshot: FinancialStateSnapshot;
  onOpenAccounts: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { settings: reminderSettings } = useReminders();
  const activeCategories = orderCategoriesForDirection(snapshot.categories, "expense");
  const currencies = useMemo(() => [...new Set([
    snapshot.baseCurrency,
    ...snapshot.accounts.filter((account) => account.isActive).map((account) => account.currency),
  ])].sort(), [snapshot.accounts, snapshot.baseCurrency]);
  const activeItems = useMemo(() => sortPlannedExpenses(
    snapshot.plannedExpenses.filter((item) => item.status === "pending"),
  ), [snapshot.plannedExpenses]);
  const history = useMemo(() => snapshot.plannedExpenses
    .filter((item) => item.status !== "pending")
    .sort((left, right) =>
      (right.completedAt ?? right.cancelledAt ?? right.updatedAt) -
      (left.completedAt ?? left.cancelledAt ?? left.updatedAt) || right.id.localeCompare(left.id)
    ), [snapshot.plannedExpenses]);

  const createMutation = useCreatePlannedExpense();
  const updateMutation = useUpdatePlannedExpense();
  const cancelMutation = useCancelPlannedExpense();
  const completeMutation = useCompletePlannedExpense();
  const isWriting = createMutation.isPending || updateMutation.isPending || cancelMutation.isPending || completeMutation.isPending;

  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState<ExpenseDraft>(() => newDraft(snapshot));
  const [draftErrors, setDraftErrors] = useState<DraftErrors>({});
  const [editing, setEditing] = useState<PlannedExpenseState | null>(null);
  const [editState, setEditState] = useState<ExpenseDraft>(() => newDraft(snapshot));
  const [editErrors, setEditErrors] = useState<DraftErrors>({});
  const [completing, setCompleting] = useState<PlannedExpenseState | null>(null);
  const [actualAmount, setActualAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [occurredDate, setOccurredDate] = useState(() => formatLocalDateInput());
  const [completeError, setCompleteError] = useState<string | null>(null);

  const date = (timestamp: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(timestamp);
  const categoryName = (categoryId: string) => {
    const category = snapshot.categories.find((candidate) => candidate.id === categoryId);
    return category == null ? t("capture.plannedExpenses.unknownCategory") : categoryDisplayName(category, t);
  };
  const accountName = (id: string | null) => id == null
    ? t("capture.plannedExpenses.unknownAccount")
    : snapshot.accounts.find((account) => account.id === id)?.name ?? t("capture.plannedExpenses.unknownAccount");

  /** A planned expense completed or cancelled meanwhile gets its own message; other failures the shared mapping. */
  const plannedFailure = (failure: unknown, action: keyof typeof REFUSAL.plannedExpenseNotPending, fallbackKey: string): string =>
    hasValidationMessage(failure, REFUSAL.plannedExpenseNotPending[action])
      ? t("capture.plannedExpenses.errors.notPending")
      : actionFailureMessage(t, failure, fallbackKey);

  const openEdit = (item: PlannedExpenseState) => {
    setEditing(item);
    setEditState(editDraft(item));
    setEditErrors({});
  };

  const openComplete = (item: PlannedExpenseState) => {
    const compatible = snapshot.accounts.filter((account) => account.isActive && account.currency === item.estimatedAmount.currency);
    setCompleting(item);
    setActualAmount(editDraft(item).amount);
    setAccountId(compatible[0]?.id ?? "");
    setOccurredDate(formatLocalDateInput());
    setCompleteError(null);
  };

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    if (isWriting) return;
    const validated = validateDraft(draft, t);
    setDraftErrors(validated.errors);
    if (Object.keys(validated.errors).length > 0 || validated.amount == null) return;
    createMutation.mutate({
      label: draft.label.trim(),
      estimatedAmount: { minorUnits: validated.amount, currency: draft.currency },
      categoryId: draft.categoryId,
      priority: draft.priority,
      dueDate: validated.dueDate,
      note: draft.note.trim(),
    }, {
      onSuccess: () => {
        setDraft(newDraft(snapshot));
        setDraftErrors({});
        setCreateOpen(false);
        toast.success(t("capture.plannedExpenses.success.created"));
      },
      onError: (failure) => setDraftErrors({ form: actionFailureMessage(t, failure, "capture.plannedExpenses.errors.createFailed") }),
    });
  };

  const submitEdit = (event: FormEvent) => {
    event.preventDefault();
    if (editing == null || isWriting) return;
    const validated = validateDraft(editState, t);
    setEditErrors(validated.errors);
    if (Object.keys(validated.errors).length > 0 || validated.amount == null) return;
    updateMutation.mutate({
      plannedExpenseId: editing.id,
      label: editState.label.trim(),
      estimatedAmount: { minorUnits: validated.amount, currency: editState.currency },
      categoryId: editState.categoryId,
      priority: editState.priority,
      dueDate: validated.dueDate,
      note: editState.note.trim(),
    }, {
      onSuccess: () => {
        setEditing(null);
        toast.success(t("capture.plannedExpenses.success.updated"));
      },
      onError: (failure) => setEditErrors({ form: plannedFailure(failure, "update", "capture.plannedExpenses.errors.updateFailed") }),
    });
  };

  const cancel = (item: PlannedExpenseState) => {
    if (isWriting || !window.confirm(t("capture.plannedExpenses.confirmCancel", { label: item.label }))) return;
    cancelMutation.mutate({ plannedExpenseId: item.id }, {
      onSuccess: () => toast.success(t("capture.plannedExpenses.success.cancelled"), { description: t("capture.plannedExpenses.success.cancelledBody", { label: item.label }) }),
      onError: (failure) => toast.error(plannedFailure(failure, "cancel", "capture.plannedExpenses.errors.cancelFailed")),
    });
  };

  const submitComplete = (event: FormEvent) => {
    event.preventDefault();
    if (completing == null || isWriting) return;
    setCompleteError(null);
    const amount = parseMajorUnits(actualAmount, completing.estimatedAmount.currency);
    const occurredAt = parseLocalDateInput(occurredDate);
    if (amount == null || amount <= 0) {
      setCompleteError(t("capture.plannedExpenses.errors.positiveAmount"));
      return;
    }
    if (accountId === "") {
      setCompleteError(t("capture.plannedExpenses.errors.accountRequired"));
      return;
    }
    if (occurredAt == null) {
      setCompleteError(t("capture.plannedExpenses.errors.invalidDate"));
      return;
    }
    const { label } = completing;
    const paid = { minorUnits: amount, currency: completing.estimatedAmount.currency };
    completeMutation.mutate({
      plannedExpenseId: completing.id,
      accountId,
      actualAmount: paid,
      occurredAt,
    }, {
      onSuccess: () => {
        setCompleting(null);
        toast.success(t("capture.plannedExpenses.success.completed"), {
          description: t("capture.plannedExpenses.success.completedBody", { label, amount: formatMoney(paid), account: accountName(accountId) }),
        });
      },
      onError: (failure) => setCompleteError(plannedFailure(failure, "complete", "capture.plannedExpenses.errors.completeFailed")),
    });
  };

  const compatibleAccounts = completing == null ? [] : snapshot.accounts.filter(
    (account) => compatibleAccountIds(snapshot.accounts, completing.estimatedAmount.currency).includes(account.id),
  );

  return (
    <div className="space-y-6">
      <Button type="button" className="w-full sm:w-auto" onClick={() => { setDraft(newDraft(snapshot)); setDraftErrors({}); setCreateOpen(true); }} disabled={isWriting}>
        <Plus className="h-4 w-4" />{t("capture.plannedExpenses.add")}
      </Button>

      {activeItems.length === 0 && (
        <div className="empty-state">
          <ListTodo className="mx-auto mb-3 h-10 w-10 opacity-40" aria-hidden="true" />
          <p>{t("capture.plannedExpenses.empty")}</p>
        </div>
      )}

      {PRIORITIES.map((priority) => {
        const items = activeItems.filter((item) => item.priority === priority);
        if (items.length === 0) return null;
        return (
          <section key={priority} className="space-y-3" aria-labelledby={`planned-${priority}`}>
            <h2 id={`planned-${priority}`} className="text-lg font-bold">{t(`capture.plannedExpenses.priorityGroups.${priority}`)}</h2>
            <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">{items.map((item) => (
              <li key={item.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start gap-3">
                  <IconTile icon={categoryIcon(snapshot.categories.find((candidate) => candidate.id === item.categoryId))} />
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words font-semibold">{item.label}</h3>
                    <p className="text-sm text-muted-foreground">{categoryName(item.categoryId)} · {item.dueDate == null ? t("capture.plannedExpenses.noDueDate") : date(item.dueDate)}</p>
                    {item.note && <p className="mt-1 break-words text-sm">{item.note}</p>}
                  </div>
                  <p className="shrink-0 font-bold tabular-nums">{formatMoney(item.estimatedAmount)}</p>
                </div>
                <div className="mt-3 flex items-center">
                  <Button type="button" variant="outline" className="mr-auto px-3" onClick={() => openComplete(item)} disabled={isWriting}><CheckCircle2 className="h-4 w-4" />{t("capture.plannedExpenses.actions.complete")}</Button>
                  {item.dueDate != null && (
                    <Button type="button" size="icon" variant="ghost" aria-label={`${t("reminders.calendar.add")} : ${item.label}`} title={t("reminders.calendar.add")} onClick={() => downloadCalendarExport(createReminderCalendar({
                      id: `planned-expense-${item.id}`,
                      label: item.label,
                      startsAt: item.dueDate!,
                      locale: i18n.language.toLowerCase().startsWith("fr") ? "fr" : "en",
                      alarmMinutesBefore: reminderSettings.types.planned_expense.leadDays.map((day) => day * 24 * 60),
                    }))}><CalendarPlus className="h-4 w-4" /></Button>
                  )}
                  <Button type="button" size="icon" variant="ghost" aria-label={`${t("capture.plannedExpenses.actions.edit")} : ${item.label}`} title={t("capture.plannedExpenses.actions.edit")} onClick={() => openEdit(item)} disabled={isWriting}><Pencil className="h-4 w-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" aria-label={`${t("capture.plannedExpenses.actions.cancel")} : ${item.label}`} title={t("capture.plannedExpenses.actions.cancel")} onClick={() => cancel(item)} disabled={isWriting}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}</ul>
          </section>
        );
      })}

      {history.length > 0 && (
        <details className="overflow-hidden rounded-lg border border-border bg-card">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1 px-4 py-3 font-semibold">
            {t("capture.plannedExpenses.history.title")} <span className="font-normal tabular-nums text-muted-foreground">({history.length})</span>
          </summary>
            <ul className="divide-y divide-border border-t border-border">{history.map((item) => {
              const closedAt = item.completedAt ?? item.cancelledAt ?? item.updatedAt;
              return (
                <li key={item.id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto]">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="font-semibold">{item.label}</p>
                      <p className="text-sm font-medium">{t(`capture.plannedExpenses.statuses.${item.status}`)}</p>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{categoryName(item.categoryId)} · {t(`capture.plannedExpenses.priorities.${item.priority}`)}</p>
                  </div>
                  <dl className="grid gap-x-5 gap-y-1 text-sm md:grid-cols-2 md:text-right">
                    <div><dt className="text-muted-foreground">{t("capture.plannedExpenses.history.estimated")}</dt><dd className="font-medium tabular-nums">{formatMoney(item.estimatedAmount)}</dd></div>
                    {item.actualAmount && <div><dt className="text-muted-foreground">{t("capture.plannedExpenses.history.actual")}</dt><dd className="font-medium tabular-nums">{formatMoney(item.actualAmount)}</dd></div>}
                    {item.status === "completed" && <div><dt className="text-muted-foreground">{t("capture.plannedExpenses.history.account")}</dt><dd>{accountName(item.completedAccountId)}</dd></div>}
                    <div><dt className="text-muted-foreground">{t(item.status === "completed" ? "capture.plannedExpenses.history.completedAt" : "capture.plannedExpenses.history.cancelledAt")}</dt><dd>{date(closedAt)}</dd></div>
                  </dl>
                </li>
              );
            })}</ul>
        </details>
      )}

      <Dialog open={createOpen} onOpenChange={(open) => { if (!isWriting) setCreateOpen(open); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>{t("capture.plannedExpenses.createTitle")}</DialogTitle><DialogDescription>{t("capture.plannedExpenses.createDescription")}</DialogDescription></DialogHeader>
          <form onSubmit={submitCreate} noValidate>
            {draftErrors.form != null && <p role="alert" className="text-sm text-destructive">{draftErrors.form}</p>}
            <ExpenseFields draft={draft} errors={draftErrors} categories={activeCategories} currencies={currencies} onChange={(patch) => { setDraft((current) => ({ ...current, ...patch })); setDraftErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, undefined])) })); }} />
            <Button type="submit" disabled={isWriting || activeCategories.length === 0} className="mt-5 w-full sm:w-auto">{createMutation.isPending ? t("capture.plannedExpenses.actions.saving") : t("capture.plannedExpenses.actions.create")}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editing != null} onOpenChange={(open) => { if (!open && !isWriting) setEditing(null); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>{t("capture.plannedExpenses.editTitle")}</DialogTitle></DialogHeader>
          <form onSubmit={submitEdit} noValidate>
            {editErrors.form != null && <p role="alert" className="text-sm text-destructive">{editErrors.form}</p>}
            <ExpenseFields draft={editState} errors={editErrors} categories={editing == null || activeCategories.some(({ id }) => id === editing.categoryId) ? activeCategories : [...activeCategories, ...snapshot.categories.filter(({ id }) => id === editing.categoryId)]} currencies={[...new Set([...currencies, editState.currency])]} onChange={(patch) => { setEditState((current) => ({ ...current, ...patch })); setEditErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, undefined])) })); }} />
            <Button type="submit" disabled={isWriting} className="mt-5 w-full sm:w-auto">{updateMutation.isPending ? t("capture.plannedExpenses.actions.saving") : t("capture.plannedExpenses.actions.save")}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={completing != null} onOpenChange={(open) => { if (!open && !isWriting) setCompleting(null); }}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("capture.plannedExpenses.completeTitle")}</DialogTitle>
            <DialogDescription>{t("capture.plannedExpenses.completeWarning")}</DialogDescription>
          </DialogHeader>
          {completing && <form onSubmit={submitComplete} className="space-y-4 pt-2" noValidate>
            {completeError != null && <p role="alert" className="text-sm text-destructive">{completeError}</p>}
            <div className="grid gap-3 border-y border-border bg-muted px-3 py-3 sm:grid-cols-2">
              <div><p className="text-xs text-muted-foreground">{t("capture.plannedExpenses.fields.label")}</p><p className="font-medium">{completing.label}</p></div>
              <div><p className="text-xs text-muted-foreground">{t("capture.plannedExpenses.fields.category")}</p><p className="font-medium">{categoryName(completing.categoryId)}</p></div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="planned-actual">{t("capture.plannedExpenses.fields.actualAmount")}</Label>
              <div className="grid grid-cols-[1fr_auto] gap-2"><Input id="planned-actual" inputMode="decimal" value={actualAmount} onChange={(event) => setActualAmount(event.target.value)} required /><span className="flex items-center border-l border-border pl-3 text-sm font-semibold">{completing.estimatedAmount.currency}</span></div>
            </div>
            {compatibleAccounts.length === 0 ? (
              <div className="rounded-lg border border-border bg-muted p-4">
                <p className="text-sm">{t("capture.plannedExpenses.noCompatibleAccount", { currency: completing.estimatedAmount.currency })}</p>
                <Button type="button" variant="outline" className="mt-3" onClick={() => { setCompleting(null); onOpenAccounts(); }}>{t("capture.plannedExpenses.openAccounts")}</Button>
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="planned-account">{t("capture.plannedExpenses.fields.account")}</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger id="planned-account"><SelectValue placeholder={t("capture.plannedExpenses.fields.selectAccount")} /></SelectTrigger>
                  <SelectContent>{compatibleAccounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name} · {account.currency}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2"><Label htmlFor="planned-occurred">{t("capture.plannedExpenses.fields.occurredAt")}</Label><Input id="planned-occurred" type="date" value={occurredDate} onChange={(event) => setOccurredDate(event.target.value)} required /></div>
            <Button type="submit" disabled={isWriting || compatibleAccounts.length === 0} className="w-full sm:w-auto">{completeMutation.isPending ? t("capture.plannedExpenses.actions.completing") : t("capture.plannedExpenses.actions.confirmComplete")}</Button>
          </form>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
