import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Mic } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { cn } from "@/lib/utils.ts";
import { Button } from "@/components/ui/button.tsx";
import { Select, SelectContent, SelectEmptyState, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import { useCreateAccount, useCurrencyContext, useDeleteTransaction, useHasAnyMoneyMovement, useRecordTransaction } from "@/hooks/useFinancialState.ts";
import { DEFAULT_BASE_CURRENCY } from "@/domain/currencyStore.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";
import { amountPlaceholder, currencyLabel, formatMoney, majorUnitsInput, parseMajorUnits } from "@/money/money.ts";
import { recordCoachFormFault } from "@/coach/index.ts";
import { readQuickEntry } from "@/capture/quickEntry.ts";
import { QUICK_LINE_COUNT_SHOWN_FROM, quickLineCountThisMonth, recordQuickLineSave } from "@/capture/quickLineStats.ts";
import { suggestCategory } from "@/domain/categorySuggestion.ts";
import { frequentPurchases, quickLineExample } from "@/domain/frequentPurchases.ts";
import { appendDictated } from "@/voice/dictation.ts";
import DictationButton from "@/voice/DictationButton.tsx";
import { useDictation } from "@/voice/useDictation.ts";
import { readVoiceProfile } from "@/voice/setup/voiceProfile.ts";
import { setupLanguage } from "@/voice/setup/voiceSetup.ts";
import PackMicButton from "@/voice/pack/PackMicButton.tsx";
import { CHOSEN, type Direction, isoDateToTimestamp, todayIsoDate, useActiveAccounts, useOrderedCategories, useRecentAccountId, useRecentCaptureTransactions } from "./captureContext.ts";
import { QuickUnderstood } from "./QuickUnderstood.tsx";

/** How long the pointer to the keyboard's microphone stays after the mic button is tapped. */
const KEYBOARD_MIC_TIP_MS = 6_000;

type TransactionFormProps = {
  direction: Direction;
  onDone: () => void;
};

export function TransactionForm({ direction, onDone }: TransactionFormProps) {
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
  // Purchases of the same line already saved ("taxi 500 et pain 250": one after the other).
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
  // Until the voice set-up has run on this phone, the tip offers it.
  const [voiceProfile] = useState(readVoiceProfile);
  useEffect(() => {
    if (!keyboardMicTip) return;
    const timerId = window.setTimeout(() => setKeyboardMicTip(false), KEYBOARD_MIC_TIP_MS);
    return () => window.clearTimeout(timerId);
  }, [keyboardMicTip]);

  useEffect(() => {
    setSelectedDirection(direction);
    setAccountId(accounts.find((account) => account.id === recentAccountId)?.id ?? accounts[0]?.id ?? "");
    // Filled when the sheet opens for something new, never while it is being typed in.
  }, [direction, recentAccountId, accounts.length]);

  useEffect(() => {
    // At once, before the dialog picks a field: a delay took the cursor from people already typing.
    amountRef.current?.focus({ preventScroll: true });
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
        // The next purchase of the same line is ready; the sheet stays open.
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
        <Button type="button" variant="outline" aria-pressed={selectedDirection === "expense"} className={cn("w-full", selectedDirection === "expense" && CHOSEN)} onClick={() => setSelectedDirection("expense")}>
          <ArrowUp className="mr-1 h-4 w-4" />
          {t("capture.transaction.expense")}
        </Button>
        <Button type="button" variant="outline" aria-pressed={selectedDirection === "income"} className={cn("w-full", selectedDirection === "income" && CHOSEN)} onClick={() => setSelectedDirection("income")}>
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
