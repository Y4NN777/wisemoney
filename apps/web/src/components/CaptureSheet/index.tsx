import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowRightLeft, ArrowUp, Mic, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog.tsx";
import { Input } from "../ui/input.tsx";
import { Label } from "../ui/label.tsx";
import { Button } from "../ui/button.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs.tsx";
import { Select, SelectContent, SelectEmptyState, SelectItem, SelectTrigger, SelectValue } from "../ui/select.tsx";
import {
  useCreateAccount, useCurrencyContext, useDeleteTransaction, useFinancialState, useHasAnyMoneyMovement,
  useRecordGoalContribution, useRecordTransaction, useRecordTransfer, useTransactionsInRange,
} from "../../hooks/useFinancialState.ts";
import { convertUsingContext, DEFAULT_BASE_CURRENCY } from "../../domain/currencyStore.ts";
import { categoryDisplayName } from "../../lib/categoryName.ts";
import { amountPlaceholder, currencyLabel, formatMoney, majorUnitsInput, parseMajorUnits } from "../../types/money.ts";
import { orderCategoriesForDirection, recentAccountIds, recentCategoryIds } from "../../domain/captureOrdering.ts";
import { recordCoachFormFault } from "../../coach/index.ts";
import { readQuickEntry, type QuickItem } from "../../capture/quickEntry.ts";
import { QUICK_LINE_COUNT_SHOWN_FROM, quickLineCountThisMonth, recordQuickLineSave } from "../../capture/quickLineStats.ts";
import { suggestCategory } from "../../domain/categorySuggestion.ts";
import { useKeyboardInset } from "../../lib/keyboardInset.ts";
import { frequentPurchases, quickLineExample } from "../../domain/frequentPurchases.ts";
import type { TransactionDisplay } from "../../domain/financialState.ts";
import { appendDictated } from "../../voice/dictation.ts";
import DictationButton from "../../voice/DictationButton.tsx";
import { useDictation } from "../../voice/useDictation.ts";
import { readVoiceProfile } from "../../voice/setup/voiceProfile.ts";
import { setupLanguage } from "../../voice/setup/voiceSetup.ts";
import PackMicButton from "../../voice/pack/PackMicButton.tsx";

/** The sheet starts on the amount, unless the person was quicker and is already writing elsewhere. */
function focusUnlessTyping(field: HTMLInputElement | null) {
  const current = document.activeElement;
  if (current instanceof HTMLInputElement && current !== field && current.value !== "") return;
  field?.focus();
}

export type CaptureMode = "transaction" | "transfer" | "goal";
const CAPTURE_MODES: readonly CaptureMode[] = ["transaction", "transfer", "goal"];
const DIRECTIONS = ["income", "expense"] as const;
type Direction = (typeof DIRECTIONS)[number];

/**
 * Opens the capture sheet over the current screen by adding `capture` to the
 * URL search (replaced on close — the sheet is an overlay, not a destination).
 * The router's own history instance is used directly: search reducers are typed
 * against route-level search contracts the sheet (route-agnostic) cannot satisfy.
 */
export function useOpenCaptureSheet(): (mode: CaptureMode, direction?: Direction) => void {
  const router = useRouter();
  const history = router.history as { replace: (path: string) => void };
  return (mode, direction) => {
    const url = new URL(window.location.href);
    url.searchParams.set("capture", mode);
    if (direction != null) url.searchParams.set("direction", direction);
    history.replace(`${url.pathname}${url.search}`);
  };
}

function isCaptureMode(value: unknown): value is CaptureMode {
  return typeof value === "string" && (CAPTURE_MODES as readonly string[]).includes(value);
}

function isDirection(value: unknown): value is Direction {
  return typeof value === "string" && (DIRECTIONS as readonly string[]).includes(value);
}

function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Local-noon timestamp for a YYYY-MM-DD date input value (DST-safe). */
function isoDateToTimestamp(value: string): number {
  return new Date(`${value}T12:00:00`).getTime();
}

/** Mounted with the open sheet: keeps --keyboard-inset current so the sheet sits above the keyboard. */
function KeyboardInsetWatcher() {
  useKeyboardInset();
  return null;
}

export default function CaptureSheet() {
  const { t } = useTranslation();
  const location = useLocation();
  const router = useRouter();
  const rawCapture = (location.search as Record<string, unknown>).capture;
  const rawDirection = (location.search as Record<string, unknown>).direction;
  const open = isCaptureMode(rawCapture);
  const mode: CaptureMode = open ? rawCapture : "transaction";
  const initialDirection: Direction = isDirection(rawDirection) ? rawDirection : "expense";

  const mutateSearch = (mutate: (params: URLSearchParams) => void) => {
    const url = new URL(window.location.href);
    mutate(url.searchParams);
    const history = router.history as { replace: (path: string) => void };
    history.replace(`${url.pathname}${url.search}`);
  };

  const closeSheet = () => {
    mutateSearch((params) => {
      params.delete("capture");
      params.delete("direction");
    });
  };

  const switchMode = (nextMode: CaptureMode) => {
    mutateSearch((params) => {
      params.set("capture", nextMode);
    });
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) closeSheet(); }}>
      {open && (
        <DialogContent
          className="inset-x-0 bottom-[var(--keyboard-inset,0px)] top-auto max-h-[calc(92dvh-var(--keyboard-inset,0px))] w-full translate-x-0 translate-y-0 rounded-t-2xl rounded-b-none border-b-0 p-4 pt-2 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom sm:bottom-auto sm:left-[50%] sm:top-[50%] sm:w-[calc(100%-2rem)] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:rounded-b-none sm:border-b sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95"
          aria-describedby={undefined}
        >
          <KeyboardInsetWatcher />
          {/* Visible title row: the close button lives here, clear of the tab list. */}
          <DialogHeader className="flex flex-row items-center pr-10 pb-2 pt-1">
            <DialogTitle className="text-sm font-semibold">{t("capture.heading")}</DialogTitle>
          </DialogHeader>
          {/* Real tabs: arrow keys move between them and each form is the panel of its tab. Activation
              is manual (Enter or Space) because each form takes the focus to its amount field. */}
          <Tabs value={mode} onValueChange={(next) => switchMode(next as CaptureMode)} activationMode="manual" className="grid gap-4">
            <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-md bg-muted p-1 shadow-none" aria-label={t("capture.ariaLabel")}>
              {CAPTURE_MODES.map((candidate) => (
                <TabsTrigger
                  key={candidate}
                  value={candidate}
                  className="min-h-11 whitespace-normal rounded-sm px-2 text-sm font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none"
                >
                  {t(`capture.tabs.${candidate}`)}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="transaction" className="mt-0" tabIndex={-1}><TransactionForm direction={initialDirection} onDone={closeSheet} /></TabsContent>
            <TabsContent value="transfer" className="mt-0" tabIndex={-1}><TransferForm onDone={closeSheet} /></TabsContent>
            <TabsContent value="goal" className="mt-0" tabIndex={-1}><GoalForm onDone={closeSheet} /></TabsContent>
          </Tabs>
        </DialogContent>
      )}
    </Dialog>
  );
}

function useActiveAccounts() {
  const { data: snapshot } = useFinancialState();
  const accounts = useMemo(() => snapshot?.accounts.filter((account) => account.isActive) ?? [], [snapshot]);
  const categories = useMemo(() => snapshot?.categories ?? [], [snapshot]);
  return { snapshot, accounts, categories };
}

const RECENT_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
/** How long the pointer to the keyboard's microphone stays after the mic button is tapped. */
const KEYBOARD_MIC_TIP_MS = 6_000;
const NO_TRANSACTIONS: TransactionDisplay[] = [];

/** The last 90 days of movements, read once for category order, the recent account and suggestions. */
function useRecentCaptureTransactions(): TransactionDisplay[] {
  const recentWindow = useMemo(() => ({ start: Date.now() - RECENT_WINDOW_MS, end: Date.now() }), []);
  return useTransactionsInRange(recentWindow.start, recentWindow.end).data ?? NO_TRANSACTIONS;
}

/** Categories ordered for the picker by recent use. */
function useOrderedCategories(direction: Direction, recentTransactions: readonly TransactionDisplay[]) {
  const { categories } = useActiveAccounts();
  return useMemo(() => orderCategoriesForDirection(
    categories,
    direction,
    recentCategoryIds(recentTransactions),
  ), [categories, direction, recentTransactions]);
}

function useRecentAccountId(recentTransactions: readonly TransactionDisplay[]): string | null {
  return useMemo(() => recentAccountIds(recentTransactions, 1)[0] ?? null, [recentTransactions]);
}

type QuickUnderstoodProps = {
  id: string;
  listening: boolean;
  items: readonly QuickItem[];
  /** The direction that will be recorded: said in the line, or chosen with the buttons. */
  direction: Direction;
  /** The account the movement goes to, named when there is a choice (audit: it was chosen silently). */
  accountName: string | null;
  savedFromLine: number;
  formatAmount: (major: string) => string;
  onUseUnitPrice: (unitPrice: string) => void;
};

/**
 * What the quick line understood, before anything is saved: "2 000 F CFA · Dépense · « taxi »".
 * A doubtful reading says so; a unit price can be counted instead of the total; further purchases
 * of the same line are listed and come next (W1 plan, step 2).
 */
function QuickUnderstood({ id, listening, items, direction, accountName, savedFromLine, formatAmount, onUseUnitPrice }: QuickUnderstoodProps) {
  const { t } = useTranslation();
  const [first, ...rest] = items;
  let body: React.ReactNode;
  if (listening) {
    body = `${t("voice.listening")} ${t("voice.onDevice")}`;
  } else if (first == null) {
    body = null;
  } else if (first.amount == null) {
    body = t("capture.quick.noAmount");
  } else {
    const amount = first.reading?.how === "quantity"
      ? t("capture.quick.quantity", { quantity: first.reading.quantity, unitPrice: formatAmount(String(first.reading.unitPrice)), total: formatAmount(first.amount) })
      : formatAmount(first.amount);
    const parts = [amount];
    parts.push(t(`capture.transaction.${direction}`));
    if (first.note.length > 0) parts.push(t("capture.quick.noteQuoted", { note: first.note }));
    if (accountName != null) parts.push(accountName);
    const unitPrice = first.reading?.how === "quantity" ? first.alternatives[0] : undefined;
    body = (
      <>
        <span className={first.confidence === "check" ? "font-medium text-attention" : "font-medium text-foreground"}>
          {first.confidence === "check" ? `${t("capture.quick.check")} ` : ""}{parts.join(" · ")}
        </span>
        {unitPrice != null && (
          <button type="button" className="ml-2 font-medium text-primary underline underline-offset-2" onClick={() => onUseUnitPrice(unitPrice)}>
            {t("capture.quick.useUnitPrice", { amount: formatAmount(unitPrice) })}
          </button>
        )}
        {rest.length > 0 && (
          <span className="mt-0.5 block">
            {t("capture.quick.next", { list: rest.map((item) => [item.note, item.amount == null ? "" : formatAmount(item.amount)].filter(Boolean).join(" ")).join(", ") })}
          </span>
        )}
        {savedFromLine > 0 && <span className="mt-0.5 block">{t("capture.quick.savedFromLine", { count: savedFromLine })}</span>}
      </>
    );
  }
  return <p id={id} className="text-xs text-muted-foreground" aria-live="polite">{body}</p>;
}

type TransactionFormProps = {
  direction: Direction;
  onDone: () => void;
};

function TransactionForm({ direction, onDone }: TransactionFormProps) {
  const { t, i18n } = useTranslation();
  const { accounts } = useActiveAccounts();
  // False only before the very first movement: that save gets the explanatory message.
  const hadMovement = useHasAnyMoneyMovement().data;
  const currencyContextQuery = useCurrencyContext();
  const recordTx = useRecordTransaction();
  const createAccountMutation = useCreateAccount();
  const deleteTx = useDeleteTransaction();
  const amountRef = useRef<HTMLInputElement | null>(null);

  const [selectedDirection, setSelectedDirection] = useState<Direction>(direction);
  const [amountStr, setAmountStr] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState("");
  const [dateStr, setDateStr] = useState(todayIsoDate());
  const [error, setError] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [quick, setQuick] = useState("");
  // The amount the quick line last filled, so erasing its number clears it but not one typed by hand.
  const quickAmount = useRef<string | null>(null);
  // Purchases of the same line already saved ("taxi 500 et pain 250": one after the other, W1 D2a).
  const [savedFromLine, setSavedFromLine] = useState(0);
  // Movements saved from the quick line this month, on this device only (shown from the third).
  const [quickMonthCount, setQuickMonthCount] = useState(() => quickLineCountThisMonth());

  // One line typed or dictated ("taxi 2000") fills the fields below; nothing is saved before Add (ADR-0014).
  const applyQuick = (text: string) => {
    setQuick(text);
    const [entry = { amount: null, direction: null, note: "" }] = readQuickEntry(text, { currency });
    const previous = quickAmount.current;
    if (entry.amount != null) setAmountStr(entry.amount);
    else if (previous != null) setAmountStr((current) => (current === previous ? "" : current));
    quickAmount.current = entry.amount;
    if (entry.direction != null) setSelectedDirection(entry.direction);
    setNote(entry.note);
  };
  const dictation = useDictation({
    locale: i18n.resolvedLanguage ?? i18n.language,
    onDeviceOnly: true,
    onText: (spoken) => { setSavedFromLine(0); applyQuick(appendDictated(quick, spoken)); },
    onFailure: (failure) => setError(t(failure === "denied" ? "voice.denied" : failure === "silent" ? "voice.silent" : "voice.failed")),
  });

  const recentTransactions = useRecentCaptureTransactions();
  const orderedCategories = useOrderedCategories(selectedDirection, recentTransactions);
  const recentAccountId = useRecentAccountId(recentTransactions);
  // A category picked by hand is never replaced by a suggestion.
  const [categoryChosen, setCategoryChosen] = useState(false);
  const suggestion = useMemo(
    () => suggestCategory(note, selectedDirection, recentTransactions, new Set(orderedCategories.map((category) => category.id))),
    [note, selectedDirection, recentTransactions, orderedCategories],
  );
  const suggestedId = suggestion?.categoryId ?? "";
  useEffect(() => {
    if (!categoryChosen) setCategoryId(suggestedId);
  }, [suggestedId, categoryChosen]);
  const showSuggested = !categoryChosen && suggestedId !== "" && categoryId === suggestedId;
  // The user's own frequent purchases: one tap fills the line, and the example is theirs (E1).
  const frequent = useMemo(() => frequentPurchases(recentTransactions.map((transaction) => ({
    note: transaction.note,
    direction: transaction.direction,
    amount: majorUnitsInput(transaction.amount),
    timestamp: transaction.timestamp,
  })), selectedDirection), [recentTransactions, selectedDirection]);
  const example = quickLineExample(frequent, new Date().getHours(), {
    morning: t("capture.quick.starters.morning"),
    midday: t("capture.quick.starters.midday"),
    evening: t("capture.quick.starters.evening"),
  });
  const quickRef = useRef<HTMLInputElement | null>(null);
  // Without dictation on the phone, the mic button opens the keyboard and points to its own mic.
  const [keyboardMicTip, setKeyboardMicTip] = useState(false);
  // Until the voice set-up has run on this phone, the tip offers it (W3).
  const [voiceProfile] = useState(readVoiceProfile);
  useEffect(() => {
    if (!keyboardMicTip) return;
    const timerId = window.setTimeout(() => setKeyboardMicTip(false), KEYBOARD_MIC_TIP_MS);
    return () => window.clearTimeout(timerId);
  }, [keyboardMicTip]);

  useEffect(() => {
    setSelectedDirection(direction);
    setAccountId(accounts.find((account) => account.id === recentAccountId)?.id ?? accounts[0]?.id ?? "");
    // Prefill only when the sheet mounts with new intent
  }, [direction, recentAccountId, accounts.length]);

  useEffect(() => {
    const timerId = window.setTimeout(() => focusUnlessTyping(amountRef.current), 120);
    return () => window.clearTimeout(timerId);
  }, []);

  const baseCurrency = currencyContextQuery.data?.baseCurrency ?? DEFAULT_BASE_CURRENCY;
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const currency = selectedAccount?.currency ?? baseCurrency;
  const amount = parseMajorUnits(amountStr, currency);
  const dateIsToday = dateStr === todayIsoDate();
  const quickItems = useMemo(() => (quick.trim().length > 0 ? readQuickEntry(quick, { currency }) : []), [quick, currency]);
  const majorToMoney = (major: string) => formatMoney({ minorUnits: parseMajorUnits(major, currency) ?? 0, currency });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (amount == null || amount <= 0) {
      recordCoachFormFault("capture.transaction.amount", "transactions");
      setError(t("capture.transaction.errors.validAmount"));
      return;
    }
    if (categoryId === "") {
      recordCoachFormFault("capture.transaction.category", "transactions");
      setError(t("capture.transaction.errors.selectCategory"));
      return;
    }
    try {
      let resolvedAccountId = accountId;
      if (resolvedAccountId === "") {
        // Silent default account: the first movement never requires setup.
        setCreatingAccount(true);
        resolvedAccountId = await createAccountMutation.mutateAsync({
          name: t("captureSheet.cashName"),
          type: "cash",
          initialBalance: { minorUnits: 0, currency: baseCurrency },
        });
        setCreatingAccount(false);
      }
      const recordedEventId = await recordTx.mutateAsync({
        accountId: resolvedAccountId,
        categoryId,
        amount: { minorUnits: amount, currency },
        direction: selectedDirection,
        ...(note ? { note } : {}),
        ...(dateIsToday ? {} : { occurredAt: isoDateToTimestamp(dateStr) }),
      });
      const accountName = accounts.find((account) => account.id === resolvedAccountId)?.name ?? t("captureSheet.cashName");
      toast.success(hadMovement === false
        ? t("captureSheet.firstSaved", { account: accountName })
        : t(selectedDirection === "income" ? "capture.transaction.incomeRecorded" : "capture.transaction.expenseRecorded"), {
        action: {
          label: t("captureSheet.undo"),
          onClick: () => deleteTx.mutate({ originalEventId: recordedEventId }),
        },
      });
      if (quick.trim().length > 0) setQuickMonthCount(recordQuickLineSave());
      setAmountStr("");
      setNote("");
      quickAmount.current = null;
      const next = quickItems[1];
      if (next != null) {
        // The next purchase of the same line is ready; the sheet stays open (W1 D2a).
        setSavedFromLine((count) => count + 1);
        setCategoryChosen(false);
        setCategoryId("");
        applyQuick(quick.slice(next.from));
        return;
      }
      setQuick("");
      setSavedFromLine(0);
      setCategoryChosen(false);
      onDone();
    } catch {
      setCreatingAccount(false);
      recordCoachFormFault("capture.transaction.save", "transactions");
      const message = t("capture.transaction.errors.failed");
      setError(message);
      toast.error(message);
    }
  };

  return (
    <form onSubmit={(event) => { void handleSubmit(event); }} className="space-y-4">
      <div className="space-y-1.5">
        <div className="relative">
          <Input
            id="capture-sheet-quick"
            ref={quickRef}
            type="text"
            value={quick}
            onChange={(event) => { setSavedFromLine(0); setKeyboardMicTip(false); applyQuick(event.target.value); }}
            onKeyDown={(event) => {
              // Enter shows the amount understood instead of saving a half-filled movement.
              if (event.key === "Enter") {
                event.preventDefault();
                amountRef.current?.focus();
              }
            }}
            placeholder={t("capture.quick.placeholderExample", { example })}
            aria-label={t("capture.quick.label")}
            aria-describedby="capture-sheet-quick-hint"
            autoComplete="off"
            enterKeyHint="next"
            className="h-12 pr-14"
          />
          <div className="absolute right-1 top-1/2 -translate-y-1/2">
            {voiceProfile?.engine === "pack" ? (
              <PackMicButton
                language={setupLanguage(i18n.resolvedLanguage ?? i18n.language)}
                onText={(spoken) => { setSavedFromLine(0); applyQuick(appendDictated(quick, spoken)); }}
                onFailure={(messageKey) => setError(t(messageKey))}
              />
            ) : dictation.supported ? (
              <DictationButton dictation={dictation} />
            ) : (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-11 w-11 shrink-0 rounded-full text-foreground"
                aria-label={t("voice.start")}
                title={t("voice.start")}
                onClick={() => { quickRef.current?.focus(); setKeyboardMicTip(true); }}
              >
                <Mic className="h-5 w-5" />
              </Button>
            )}
          </div>
        </div>
        {keyboardMicTip && (
          <p className="flex items-center gap-1.5 rounded-md bg-information-wash px-2 py-1.5 text-xs font-medium text-information" role="status">
            <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t("capture.quick.keyboardMic")}
            <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {voiceProfile == null && (
              <Link to="/settings" search={{ panel: "voice" }} className="ml-auto inline-flex min-h-8 items-center underline underline-offset-2">
                {t("capture.quick.setupVoice")}
              </Link>
            )}
          </p>
        )}
        <QuickUnderstood
          id="capture-sheet-quick-hint"
          listening={dictation.listening}
          items={quickItems}
          direction={selectedDirection}
          accountName={accounts.length > 1 ? selectedAccount?.name ?? null : null}
          savedFromLine={savedFromLine}
          formatAmount={majorToMoney}
          onUseUnitPrice={(unitPrice) => { setAmountStr(unitPrice); quickAmount.current = unitPrice; }}
        />
        {quick.trim().length === 0 && quickMonthCount >= QUICK_LINE_COUNT_SHOWN_FROM && (
          <p className="text-xs text-muted-foreground">{t("capture.quick.monthCount", { count: quickMonthCount })}</p>
        )}
        {quick.trim().length === 0 && frequent.length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label={t("capture.quick.frequentLabel")} role="group">
            {frequent.map((purchase) => (
              <Button
                key={`${purchase.note}-${purchase.amount}`}
                type="button"
                variant="outline"
                size="sm"
                className="h-11 rounded-full px-3 text-sm"
                onClick={() => { setSavedFromLine(0); applyQuick(`${purchase.note} ${purchase.amount}`); }}
              >
                {purchase.note} · {majorToMoney(purchase.amount)}
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant={selectedDirection === "expense" ? "default" : "outline"} className="w-full" onClick={() => setSelectedDirection("expense")}>
          <ArrowUp className="mr-1 h-4 w-4" />
          {t("capture.transaction.expense")}
        </Button>
        <Button type="button" variant={selectedDirection === "income" ? "default" : "outline"} className="w-full" onClick={() => setSelectedDirection("income")}>
          <ArrowDown className="mr-1 h-4 w-4" />
          {t("capture.transaction.income")}
        </Button>
      </div>

      <div className="space-y-2">
        <Label htmlFor="capture-sheet-amount">{t("capture.transaction.amount")}</Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{currencyLabel(currency)}</span>
          <Input
            id="capture-sheet-amount"
            ref={amountRef}
            type="text"
            inputMode="decimal"
            placeholder={amountPlaceholder(currency)}
            value={amountStr}
            onChange={(event) => setAmountStr(event.target.value)}
            className="h-14 pl-18 text-xl tabular-nums"
            required
          />
        </div>
      </div>

      {accounts.length > 1 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="capture-sheet-account">{t("capture.transaction.account")}</Label>
            <Link to="/settings" search={{ panel: "accounts" }} className="text-xs font-medium text-ocean-primary underline underline-offset-4">
              {t("captureSheet.manageAccounts")}
            </Link>
          </div>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger id="capture-sheet-account"><SelectValue placeholder={t("capture.transaction.selectAccount")} /></SelectTrigger>
            <SelectContent>
              {accounts.map((account) => (
                <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="capture-sheet-category">{t("capture.transaction.category")}</Label>
          {showSuggested && (
            <span className="rounded-full bg-information-wash px-2 py-0.5 text-xs font-medium text-information" title={t("capture.transaction.suggestedWhy")}>
              {t("capture.transaction.suggested")}
            </span>
          )}
        </div>
        <Select value={categoryId} onValueChange={(value) => { setCategoryId(value); setCategoryChosen(true); }}>
          <SelectTrigger id="capture-sheet-category"><SelectValue placeholder={t("capture.transaction.selectCategory")} /></SelectTrigger>
          <SelectContent>
            {orderedCategories.length === 0 ? (
              <SelectEmptyState>{t("capture.empty.categoriesManage")}</SelectEmptyState>
            ) : (
              orderedCategories.map((category) => (
                <SelectItem key={category.id} value={category.id}>{categoryDisplayName(category, t)}</SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="capture-sheet-date">{t("captureSheet.date")}</Label>
          <Input
            id="capture-sheet-date"
            type="date"
            value={dateStr}
            max={todayIsoDate()}
            onChange={(event) => setDateStr(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="capture-sheet-note">{t("capture.transaction.note")}</Label>
          <Input
            id="capture-sheet-note"
            type="text"
            placeholder={t("capture.transaction.notePlaceholder")}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </div>

      {error != null && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {/* Pinned to the bottom of the visible sheet, so Ajouter stays above the keyboard. */}
      <div className="sticky bottom-0 -mx-4 bg-card px-4 pb-1 pt-2">
        <Button type="submit" disabled={recordTx.isPending || creatingAccount} className="min-h-12 w-full">
          {recordTx.isPending || creatingAccount ? t("capture.transaction.submitting") : t("captureSheet.add")}
        </Button>
      </div>
    </form>
  );
}

function TransferForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const { accounts, categories } = useActiveAccounts();
  const currencyContextQuery = useCurrencyContext();
  const recordTx = useRecordTransaction();
  const recordTransfer = useRecordTransfer();
  const createAccountMutation = useCreateAccount();
  const amountRef = useRef<HTMLInputElement | null>(null);

  const [fromAccountId, setFromAccountId] = useState("");
  const [destinationType, setDestinationType] = useState<"internal" | "external">("internal");
  const [toAccountId, setToAccountId] = useState("");
  const [externalDestination, setExternalDestination] = useState("");
  const [transferCategoryId, setTransferCategoryId] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);

  useEffect(() => {
    const timerId = window.setTimeout(() => focusUnlessTyping(amountRef.current), 120);
    return () => window.clearTimeout(timerId);
  }, []);

  const baseCurrency = currencyContextQuery.data?.baseCurrency ?? DEFAULT_BASE_CURRENCY;
  const sourceAccount = accounts.find((account) => account.id === fromAccountId);
  const targetAccount = accounts.find((account) => account.id === toAccountId);
  const currency = sourceAccount?.currency ?? baseCurrency;
  const minorUnits = parseMajorUnits(amountStr, currency);
  const transferPreview = destinationType === "internal" && sourceAccount != null && targetAccount != null && minorUnits != null && minorUnits > 0
    ? convertUsingContext(
        { minorUnits, currency: sourceAccount.currency },
        targetAccount.currency,
        currencyContextQuery.data ?? { rates: new Map() },
      )
    : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (accounts.length === 0 && destinationType === "internal") {
      setError(t("captureSheet.transferNeedsAccounts"));
      return;
    }
    if (fromAccountId === "" && destinationType === "external") {
      // Silent default account also serves outbound external payments.
      try {
        setCreatingAccount(true);
        const createdId = await createAccountMutation.mutateAsync({
          name: t("captureSheet.cashName"),
          type: "cash",
          initialBalance: { minorUnits: 0, currency: baseCurrency },
        });
        setCreatingAccount(false);
        setFromAccountId(createdId);
      } catch {
        setCreatingAccount(false);
        setError(t("capture.transfer.errors.internalFailed"));
        return;
      }
    }
    const resolvedSourceId = fromAccountId !== "" ? fromAccountId : accounts[0]?.id ?? "";
    const resolvedSource = accounts.find((account) => account.id === resolvedSourceId);
    const resolvedCurrency = resolvedSource?.currency ?? baseCurrency;
    const resolvedAmount = parseMajorUnits(amountStr, resolvedCurrency);
    if (resolvedAmount == null || resolvedAmount <= 0) {
      recordCoachFormFault("capture.transfer.amount", "virements");
      setError(t("capture.transfer.errors.validAmount"));
      return;
    }
    if (destinationType === "internal" && toAccountId === "") {
      recordCoachFormFault("capture.transfer.destination", "virements");
      setError(t("capture.transfer.errors.selectInternalDestination"));
      return;
    }
    if (destinationType === "external" && externalDestination.trim() === "") {
      recordCoachFormFault("capture.transfer.destination", "virements");
      setError(t("capture.transfer.errors.enterExternalDestination"));
      return;
    }
    if (destinationType === "external" && transferCategoryId === "") {
      recordCoachFormFault("capture.transfer.category", "virements");
      setError(t("capture.transfer.errors.selectCategory"));
      return;
    }
    const money = { minorUnits: resolvedAmount, currency: resolvedCurrency };
    try {
      if (destinationType === "internal") {
        if (resolvedSource != null && targetAccount != null && resolvedSource.currency !== targetAccount.currency && transferPreview == null) {
          setError(t("capture.transfer.errors.missingRate", { from: resolvedSource.currency, to: targetAccount.currency }));
          return;
        }
        await recordTransfer.mutateAsync({
          fromAccountId: resolvedSourceId,
          toAccountId,
          amount: money,
          ...(note ? { note } : {}),
        });
        toast.success(t("capture.transfer.internalRecorded"));
      } else {
        await recordTx.mutateAsync({
          accountId: resolvedSourceId,
          categoryId: transferCategoryId,
          amount: money,
          direction: "expense",
          merchant: externalDestination.trim(),
          ...(note ? { note } : {}),
        });
        toast.success(t("capture.transfer.externalRecorded"));
      }
      setAmountStr("");
      setNote("");
      setExternalDestination("");
      setTransferCategoryId("");
      onDone();
    } catch {
      recordCoachFormFault("capture.transfer.save", "virements");
      const message = t(destinationType === "internal" ? "capture.transfer.errors.internalFailed" : "capture.transfer.errors.externalFailed");
      setError(message);
      toast.error(message);
    }
  };

  const otherAccounts = accounts.filter((account) => account.id !== fromAccountId);
  const showCrossCurrencyHint = destinationType === "internal" && sourceAccount != null && targetAccount != null && sourceAccount.currency !== targetAccount.currency && minorUnits != null && minorUnits > 0;
  const transferRate = sourceAccount != null && targetAccount != null
    ? currencyContextQuery.data?.rates.get(`${sourceAccount.currency}/${targetAccount.currency}`)
      ?? currencyContextQuery.data?.rates.get(`${targetAccount.currency}/${sourceAccount.currency}`)
      ?? null
    : null;

  return (
    <form onSubmit={(event) => { void handleSubmit(event); }} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="capture-sheet-transfer-from">{t("capture.transfer.from")}</Label>
        <Select value={fromAccountId} onValueChange={(value) => { setFromAccountId(value); if (value === toAccountId) setToAccountId(""); }}>
          <SelectTrigger id="capture-sheet-transfer-from"><SelectValue placeholder={t("capture.transfer.fromPlaceholder")} /></SelectTrigger>
          <SelectContent>
            {accounts.length === 0 ? (
              <SelectEmptyState>{t("captureSheet.transferNeedsAccounts")}</SelectEmptyState>
            ) : (
              accounts.map((account) => (
                <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2" role="group" aria-label={t("capture.transfer.destinationType")}>
        <Label>{t("capture.transfer.destinationType")}</Label>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant={destinationType === "internal" ? "default" : "outline"} className="h-auto min-h-12 justify-start whitespace-normal px-3 py-2 text-left" onClick={() => { setDestinationType("internal"); setExternalDestination(""); setTransferCategoryId(""); }}>
            <ArrowRightLeft className="mr-2 h-4 w-4 shrink-0" />
            {t("capture.transfer.internalDestination")}
          </Button>
          <Button type="button" variant={destinationType === "external" ? "default" : "outline"} className="h-auto min-h-12 justify-start whitespace-normal px-3 py-2 text-left" onClick={() => { setDestinationType("external"); setToAccountId(""); }}>
            <ShoppingBag className="mr-2 h-4 w-4 shrink-0" />
            {t("capture.transfer.externalDestination")}
          </Button>
        </div>
      </div>

      {destinationType === "internal" ? (
        <div className="space-y-2">
          <Label htmlFor="capture-sheet-transfer-to">{t("capture.transfer.to")}</Label>
          <Select value={toAccountId} onValueChange={setToAccountId}>
            <SelectTrigger id="capture-sheet-transfer-to"><SelectValue placeholder={t("capture.transfer.toPlaceholder")} /></SelectTrigger>
            <SelectContent>
              {otherAccounts.length === 0 ? (
                <SelectEmptyState>{t("capture.empty.noOtherAccounts")}</SelectEmptyState>
              ) : (
                otherAccounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>{account.name} · {account.currency}</SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="capture-sheet-transfer-external">{t("capture.transfer.external")}</Label>
            <Input id="capture-sheet-transfer-external" type="text" placeholder={t("capture.transfer.externalPlaceholder")} value={externalDestination} onChange={(event) => setExternalDestination(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="capture-sheet-transfer-category">{t("capture.transfer.category")}</Label>
            <Select value={transferCategoryId} onValueChange={setTransferCategoryId}>
              <SelectTrigger id="capture-sheet-transfer-category"><SelectValue placeholder={t("capture.transaction.selectCategory")} /></SelectTrigger>
              <SelectContent>
                {categories.filter((category) => !category.isArchived).length === 0 ? (
                  <SelectEmptyState>{t("capture.empty.categoriesManage")}</SelectEmptyState>
                ) : categories.filter((category) => !category.isArchived).map((category) => (
                  <SelectItem key={category.id} value={category.id}>{categoryDisplayName(category, t)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </>
      )}

      <div className="space-y-2">
        <Label htmlFor="capture-sheet-transfer-amount">{t("capture.transfer.amount")}</Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{currencyLabel(currency)}</span>
          <Input
            id="capture-sheet-transfer-amount"
            ref={amountRef}
            type="text"
            inputMode="decimal"
            placeholder={amountPlaceholder(currency)}
            value={amountStr}
            onChange={(event) => setAmountStr(event.target.value)}
            className="h-14 pl-18 text-xl tabular-nums"
            required
          />
        </div>
      </div>

      {showCrossCurrencyHint && (
        transferPreview != null ? (
          <div className="border-l-2 border-ocean-primary bg-ocean-wash/45 px-3 py-2 text-sm">
            <p className="font-medium text-foreground">{t("capture.transfer.destinationReceives", { amount: formatMoney(transferPreview) })}</p>
            {transferRate != null && <p className="mt-1 text-xs text-muted-foreground">{t("capture.transfer.rateUsed", { base: transferRate.baseCurrency, rate: transferRate.rate, quote: transferRate.quoteCurrency })}</p>}
            <p className="mt-1 text-xs text-muted-foreground">{t("capture.transfer.conversionSaved")}</p>
          </div>
        ) : !currencyContextQuery.isLoading ? (
          <div className="rounded-lg border border-border bg-accent/45 p-3 text-sm">
            <p className="font-medium text-foreground">{t("capture.transfer.errors.missingRate", { from: sourceAccount?.currency, to: targetAccount?.currency })}</p>
            <Button asChild type="button" variant="link" className="mt-1 h-auto p-0 text-ocean-primary">
              <Link to="/settings">{t("capture.transfer.addRate")}</Link>
            </Button>
          </div>
        ) : null
      )}

      <div className="space-y-2">
        <Label htmlFor="capture-sheet-transfer-note">{t("capture.transfer.note")}</Label>
        <Input id="capture-sheet-transfer-note" type="text" placeholder={t("capture.transfer.notePlaceholder")} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>

      {error != null && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <Button type="submit" disabled={recordTransfer.isPending || recordTx.isPending || creatingAccount} className="min-h-12 w-full">
        {recordTransfer.isPending || recordTx.isPending || creatingAccount
          ? t("capture.transfer.submitting")
          : t(destinationType === "internal" ? "capture.transfer.submitInternal" : "capture.transfer.submitExternal")}
      </Button>
    </form>
  );
}

function GoalForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const { snapshot } = useActiveAccounts();
  const recordGoalContribMutation = useRecordGoalContribution();
  const amountRef = useRef<HTMLInputElement | null>(null);
  const activeGoals = useMemo(() => snapshot?.goals.filter((goal) => !goal.isArchived) ?? [], [snapshot]);

  const [goalId, setGoalId] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timerId = window.setTimeout(() => focusUnlessTyping(amountRef.current), 120);
    return () => window.clearTimeout(timerId);
  }, []);

  const baseCurrency = snapshot?.baseCurrency ?? "";
  const goalCurrency = activeGoals.find((goal) => goal.id === goalId)?.targetAmount.currency ?? baseCurrency;
  const amount = parseMajorUnits(amountStr, goalCurrency);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (goalId === "") {
      recordCoachFormFault("capture.goal.selection", "objectifs");
      setError(t("capture.goal.errors.selectGoal"));
      return;
    }
    if (amount == null || amount <= 0) {
      recordCoachFormFault("capture.goal.amount", "objectifs");
      setError(t("capture.goal.errors.validAmount"));
      return;
    }
    try {
      await recordGoalContribMutation.mutateAsync({ goalId, amount: { minorUnits: amount, currency: goalCurrency } });
      toast.success(t("capture.goal.recorded"));
      setAmountStr("");
      onDone();
    } catch {
      recordCoachFormFault("capture.goal.save", "objectifs");
      const message = t("capture.goal.errors.failed");
      setError(message);
      toast.error(message);
    }
  };

  return (
    <form onSubmit={(event) => { void handleSubmit(event); }} className="space-y-4">
      {activeGoals.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("captureSheet.goalsEmpty")}</p>
          <Button asChild type="button" variant="outline" className="w-full">
            <Link to="/planning">{t("captureSheet.openPlanning")}</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="capture-sheet-goal">{t("capture.tabs.goal")}</Label>
            <Select value={goalId} onValueChange={setGoalId}>
              <SelectTrigger id="capture-sheet-goal"><SelectValue placeholder={t("capture.goal.selectGoal")} /></SelectTrigger>
              <SelectContent>
                {activeGoals.map((goal) => (
                  <SelectItem key={goal.id} value={goal.id}>{goal.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="capture-sheet-goal-amount">{t("capture.goal.amount")}</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{currencyLabel(goalCurrency)}</span>
              <Input
                id="capture-sheet-goal-amount"
                ref={amountRef}
                type="text"
                inputMode="decimal"
                placeholder={amountPlaceholder(goalCurrency)}
                value={amountStr}
                onChange={(event) => setAmountStr(event.target.value)}
                className="h-14 pl-18 text-xl tabular-nums"
                required
              />
            </div>
          </div>
          {error != null && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={recordGoalContribMutation.isPending} className="min-h-12 w-full">
            {recordGoalContribMutation.isPending ? t("capture.goal.submitting") : t("capture.goal.submit")}
          </Button>
        </>
      )}
    </form>
  );
}
