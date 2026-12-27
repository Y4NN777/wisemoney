import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronsUpDown } from "lucide-react";
import { Input } from "@/components/ui/input.tsx";
import { CURRENCY_SEPARATOR, currencyDisplay } from "@/money/currencyNames.ts";
import { currencyOptions } from "@/money/currencyOptions.ts";

export default function AccountCurrencyPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const options = useMemo(() => currencyOptions(i18n.resolvedLanguage ?? i18n.language), [i18n.language, i18n.resolvedLanguage]);
  const normalized = query.trim().toLowerCase();
  const filtered = options.filter((currency) => normalized === "" || `${currency.code} ${currency.name} ${currency.countries}`.toLowerCase().includes(normalized));
  const selected = options.find(({ code }) => code === value);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (rootRef.current != null && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button id="accCurrency" type="button" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((current) => !current)}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-md border border-input bg-background px-3 py-2 text-left text-sm">
        <span className="min-w-0 truncate font-semibold">{selected == null ? value : currencyDisplay(selected.code, i18n.resolvedLanguage ?? i18n.language, selected.name)}</span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+0.25rem)] z-50 rounded-md border border-border bg-popover text-popover-foreground shadow-lg">
          <div className="border-b border-border p-2">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("capture.manage.currencySearch", { currency: value })} autoFocus />
          </div>
          <div className="max-h-[min(18rem,42dvh)] overflow-y-auto p-1" role="listbox">
            {filtered.length === 0 ? <p className="p-3 text-sm text-muted-foreground">{t("capture.manage.noCurrency")}</p> : filtered.map((currency) => (
              <button key={currency.code} type="button" role="option" aria-selected={currency.code === value}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                onClick={() => { onChange(currency.code); setOpen(false); setQuery(""); }}>
                <span className="min-w-0 truncate"><strong>{currency.code}</strong>{currency.name === currency.code ? "" : `${CURRENCY_SEPARATOR}${currency.name}`}</span>
                {currency.code === value && <Check className="h-4 w-4 shrink-0 text-ocean-primary" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
