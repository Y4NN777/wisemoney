import { useState, useEffect } from "react";
import { useMasterKey } from "@/vault/masterKeyContext.ts";
import { deleteFxRate, loadCurrencyContext, saveFxRate, setStoredBaseCurrency, DEFAULT_BASE_CURRENCY } from "@/domain/currencyStore.ts";
import { Card, CardContent } from "@/components/ui/card.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { toast } from "sonner";
import { Plus, Trash2, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Disclosure } from "@/components/ui/disclosure.tsx";
import { CurrencySelect } from "./CurrencySelect.tsx";

type FxRateEntry = {
  id: string;
  base: string;
  quote: string;
  rate: string;
  updated: number;
};

export default function CurrencySection() {
  const { t, i18n } = useTranslation();
  const masterKey = useMasterKey();
  const queryClient = useQueryClient();
  const [rates, setRates] = useState<FxRateEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [newBase, setNewBase] = useState("EUR");
  const [newQuote, setNewQuote] = useState("USD");
  const [newRate, setNewRate] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState(DEFAULT_BASE_CURRENCY);
  const [saving, setSaving] = useState(false);

  const refreshRates = async () => {
    setLoading(true);
    try {
      const context = await loadCurrencyContext(masterKey, defaultCurrency);
      setDefaultCurrency(context.baseCurrency);
      setRates([...context.rates.values()].map((rate) => ({
        id: rate.id,
        base: rate.baseCurrency,
        quote: rate.quoteCurrency,
        rate: rate.rate,
        updated: rate.lastUpdated,
      })).sort((a, b) => a.id.localeCompare(b.id)));
    } catch {
      toast.error(t("settings.currency.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshRates();
  }, [masterKey]);

  const handleDefaultCurrencyChange = (value: string) => {
    void (async () => {
      try {
        await setStoredBaseCurrency(value, masterKey);
        setDefaultCurrency(value);
        await invalidateCurrencyQueries();
        toast.success(t("settings.currency.defaultChanged", { currency: value }), {
          description: t("settings.currency.defaultChangedBody"),
        });
      } catch {
        toast.error(t("settings.currency.errors.failed"));
      }
    })();
  };

  const invalidateCurrencyQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["financialState"] }),
      queryClient.invalidateQueries({ queryKey: ["transactions"] }),
      queryClient.invalidateQueries({ queryKey: ["financialOperations"] }),
      queryClient.invalidateQueries({ queryKey: ["currencyContext"] }),
    ]);
  };

  const handleAddRate = async () => {
    if (newBase === newQuote) {
      toast.error(t("settings.currency.errors.mustDiffer"));
      return;
    }
    const parsed = parseFloat(newRate);
    if (!isFinite(parsed) || parsed <= 0) {
      toast.error(t("settings.currency.errors.invalidRate"), {
        description: t("settings.currency.errors.positiveRate"),
      });
      return;
    }
    setSaving(true);
    try {
      await saveFxRate(newBase, newQuote, newRate, masterKey);
      toast.success(t("settings.currency.rateAdded", { pair: `${newBase}/${newQuote}`, rate: newRate }));
      setNewRate("");
      await refreshRates();
      await invalidateCurrencyQueries();
    } catch {
      toast.error(t("settings.currency.errors.saveRateFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRate = async (id: string) => {
    try {
      await deleteFxRate(id);
      toast.success(t("settings.currency.rateRemoved"));
      await refreshRates();
      await invalidateCurrencyQueries();
    } catch {
      toast.error(t("settings.currency.errors.removeRateFailed"));
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        {/* Default currency */}
        <div className="space-y-2">
          <Label htmlFor="default-currency">{t("settings.currency.default")}</Label>
          <CurrencySelect id="default-currency" value={defaultCurrency} onValueChange={handleDefaultCurrencyChange} />
          <p className="text-sm text-muted-foreground">
            {t("settings.currency.defaultHelp")}
          </p>
        </div>

        {/* FX Rate table */}
        <Disclosure title={t("settings.currency.exchangeRates")}>
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => void refreshRates()} disabled={loading} aria-label={t("settings.currency.refreshRates")}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>

          {rates.length === 0 && !loading && (
            <p className="empty-state py-4">
              {t("settings.currency.emptyRates")}
            </p>
          )}

          {rates.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-border bg-card divide-y divide-border">
              {rates.map((entry) => (
                <div key={entry.id} className="interactive-surface flex items-center justify-between px-3 py-2">
                  <div>
                    <p className="text-sm font-medium">{entry.id}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("settings.currency.pairDescription", { base: entry.base, quote: entry.quote })} &middot; {new Date(entry.updated).toLocaleString(i18n.resolvedLanguage ?? i18n.language)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm tabular-nums">{entry.rate}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => { void handleDeleteRate(entry.id); }}
                      aria-label={t("settings.currency.deleteRate", { pair: entry.id })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add new rate */}
          <div className="rounded-lg border border-border bg-accent/45 p-3">
            <p className="text-xs font-medium text-muted-foreground">{t("settings.currency.addRate")}</p>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px_auto] sm:items-end">
              <div className="space-y-1">
                <Label htmlFor="rate-base" className="text-xs">{t("settings.currency.from")}</Label>
                <CurrencySelect id="rate-base" value={newBase} onValueChange={setNewBase} compact />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rate-quote" className="text-xs">{t("settings.currency.to")}</Label>
                <CurrencySelect id="rate-quote" value={newQuote} onValueChange={setNewQuote} compact />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rate-value" className="text-xs">{t("settings.currency.rate")}</Label>
                <Input
                  id="rate-value"
                  type="text"
                  placeholder="0.85"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  className="w-full"
                />
              </div>
              <Button
                size="sm"
                onClick={() => void handleAddRate()}
                disabled={saving || newRate.length === 0}
                aria-label={t("settings.currency.addRate")}
                className="w-full sm:w-11"
              >
                {saving ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
        </Disclosure>

        <p className="text-xs text-muted-foreground">
          {t("settings.currency.securityNote")}
        </p>
      </CardContent>
    </Card>
  );
}
