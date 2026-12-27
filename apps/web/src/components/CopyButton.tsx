import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";

type CopyButtonProps = {
  text: string;
  /** What is copied, when a page has more than one thing to copy. */
  label?: string;
  className?: string;
  onCopied?: () => void;
};

/** Copies a text and says so; when the browser refuses, it says that too. */
export default function CopyButton({ text, label, className = "", onCopied }: CopyButtonProps) {
  const { t } = useTranslation();
  // Remembers which text was copied, so a new text is never announced as copied already.
  const [copied, setCopied] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);

  const copy = async () => {
    setRefused(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      onCopied?.();
    } catch {
      setRefused(true);
    }
  };

  const done = copied === text;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3">
      <button type="button" onClick={() => void copy()} className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold ${className}`}>
        {done ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        {done ? t("common.copied") : label ?? t("common.copy")}
      </button>
      <span role="status" className={refused ? "text-sm" : "sr-only"}>{refused ? t("common.copyRefused") : done ? t("common.copied") : ""}</span>
    </span>
  );
}
