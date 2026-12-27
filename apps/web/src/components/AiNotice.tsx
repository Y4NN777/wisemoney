import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button.tsx";

type AiNoticeProps = {
  /** Shown until accepted: it is AI, and what stays on the device. */
  notice: string;
  /** Who processes the question; one tap away, before and after accepting. */
  details: string;
  /** The line that stays under the box once accepted. */
  reminder: string;
  accepted: boolean;
  onAccept: () => void;
};

/** The one thing to know before writing to an AI, then a quiet line that never goes away. */
export default function AiNotice({ notice, details, reminder, accepted, onAccept }: AiNoticeProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const toggle = (
    <button type="button" aria-expanded={open} onClick={() => setOpen((current) => !current)} className="relative font-semibold text-ocean-primary underline underline-offset-2 after:absolute after:-inset-x-2 after:-inset-y-3.5">
      {t("aiNotice.details")}
    </button>
  );
  if (accepted) {
    return (
      <div className="px-3 text-center text-xs text-muted-foreground" role="note">
        <p>{reminder} {toggle}</p>
        {open && <p className="mt-2">{details}</p>}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-ocean-wash px-3 py-1.5 text-xs" role="note">
      <ShieldCheck className="h-4 w-4 shrink-0 text-ocean-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1 leading-snug">
        <p><span>{notice}</span> {toggle}</p>
        {open && <p className="mt-2">{details}</p>}
      </div>
      <Button type="button" size="sm" className="h-11 min-w-11 rounded-full" onClick={onAccept}>{t("aiNotice.ok")}</Button>
    </div>
  );
}
