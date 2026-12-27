import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { currencyName } from "@/money/currencyNames.ts";
import { CURRENCY_OPTIONS, type CurrencyOption, getCurrencyName } from "./currencyCatalog.ts";

function CurrencyOptionLabel({ code, compact = false }: { code: string; compact?: boolean }) {
  const { i18n } = useTranslation();
  const name = useMemo(
    () => currencyName(code, i18n.resolvedLanguage ?? i18n.language, getCurrencyName(code)),
    [code, i18n.language, i18n.resolvedLanguage],
  );
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 rounded-md bg-ocean-wash px-2 py-0.5 text-xs font-semibold text-ocean-dark">
        {code}
      </span>
      {!compact && name !== code && <span className="truncate text-sm"><span aria-hidden="true" className="mr-1 text-muted-foreground">-</span>{name}</span>}
    </span>
  );
}

export function CurrencySelect({ id, value, onValueChange, compact = false }: { id: string; value: string; onValueChange: (value: string) => void; compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = CURRENCY_OPTIONS.find((currency) => currency.code === value);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (normalized.length === 0) return CURRENCY_OPTIONS;
    const locale = i18n.resolvedLanguage ?? i18n.language;
    return CURRENCY_OPTIONS.filter((currency) =>
      currency.code.toLowerCase().includes(normalized) ||
      currencyName(currency.code, locale, currency.name).toLowerCase().includes(normalized) ||
      t(`settings.currency.regions.${currency.region}`).toLowerCase().includes(normalized)
    );
  }, [i18n.language, i18n.resolvedLanguage, query, t]);

  const grouped = useMemo(() => ({
    Africa: filtered.filter((currency) => currency.region === "Africa"),
    Global: filtered.filter((currency) => currency.region === "Global"),
    "Precious metals": filtered.filter((currency) => currency.region === "Precious metals"),
  }), [filtered]);

  const chooseCurrency = (code: string) => {
    onValueChange(code);
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="relative">
      <Button
        id={id}
        type="button"
        variant="outline"
        className={`h-auto min-h-11 w-full justify-between px-3 py-2 text-left ${compact ? "min-w-28" : "min-h-12"}`}
        onClick={() => setOpen((next) => !next)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <CurrencyOptionLabel code={selected?.code ?? value} compact={compact} />
        <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
      </Button>
      {open && (
        <div className="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg">
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("settings.currency.search")}
                className="pl-9"
                autoFocus
              />
            </div>
          </div>
          <div className="max-h-[min(360px,55dvh)] overflow-y-auto p-1" role="listbox" aria-label={t("settings.currency.currenciesAria")}>
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t("settings.currency.noMatch")}</p>
            ) : (
              (Object.entries(grouped) as Array<[CurrencyOption["region"], CurrencyOption[]]>).map(([region, currencies]) => currencies.length > 0 && (
                <div key={region}>
                  <p className="px-2 py-1.5 text-xs font-semibold uppercase text-muted-foreground">{t(`settings.currency.regions.${region}`)}</p>
                  {currencies.map((currency) => (
                    <button
                      key={currency.code}
                      type="button"
                      className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-accent focus:bg-accent"
                      onClick={() => chooseCurrency(currency.code)}
                      role="option"
                      aria-selected={currency.code === value}
                    >
                      <CurrencyOptionLabel code={currency.code} />
                      {currency.code === value && <Check className="h-4 w-4 text-ocean-primary" />}
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
