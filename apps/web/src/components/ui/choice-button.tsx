import type { ComponentProps } from "react";
import { cn } from "@/lib/utils.ts";

/** One answer among a few, as a key that goes down: a currency, a word, a kind of account. */
export function ChoiceButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "mb-[3px] flex min-h-14 w-full items-center gap-3 rounded-[14px] border-2 border-border bg-card px-4 py-2 text-left font-semibold shadow-[0_3px_0_var(--border)] transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none disabled:opacity-60 motion-reduce:active:translate-y-0",
        "aria-pressed:border-primary aria-pressed:bg-ocean-wash aria-pressed:shadow-[0_3px_0_var(--primary)]",
        className,
      )}
      {...props}
    />
  );
}
