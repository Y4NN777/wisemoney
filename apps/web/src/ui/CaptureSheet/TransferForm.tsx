import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRightLeft, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { cn } from "@/lib/utils.ts";
import { Button } from "@/components/ui/button.tsx";
import { Select, SelectContent, SelectEmptyState, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import { useCreateAccount, useCurrencyContext, useRecordTransaction, useRecordTransfer } from "@/hooks/useFinancialState.ts";
import { convertUsingContext, DEFAULT_BASE_CURRENCY } from "@/domain/currencyStore.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";
import { amountPlaceholder, currencyLabel, formatMoney, parseMajorUnits } from "@/money/money.ts";
import { recordCoachFormFault } from "@/coach/index.ts";
import { CHOSEN, useActiveAccounts } from "./captureContext.ts";

export function TransferForm({ onDone }: { onDone: () => void }) {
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
    // At once, before the dialog picks a field: a delay took the cursor from people already typing.
    amountRef.current?.focus({ preventScroll: true });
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
          <Button type="button" variant="outline" aria-pressed={destinationType === "internal"} className={cn("h-auto min-h-12 justify-start whitespace-normal px-3 py-2 text-left", destinationType === "internal" && CHOSEN)} onClick={() => { setDestinationType("internal"); setExternalDestination(""); setTransferCategoryId(""); }}>
            <ArrowRightLeft className="mr-2 h-4 w-4 shrink-0" />
            {t("capture.transfer.internalDestination")}
          </Button>
          <Button type="button" variant="outline" aria-pressed={destinationType === "external"} className={cn("h-auto min-h-12 justify-start whitespace-normal px-3 py-2 text-left", destinationType === "external" && CHOSEN)} onClick={() => { setDestinationType("external"); setToAccountId(""); }}>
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
