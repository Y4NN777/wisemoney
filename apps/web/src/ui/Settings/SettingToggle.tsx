import { useId } from "react";

type SettingToggleProps = {
  checked: boolean;
  label: string;
  help?: string | undefined;
  onChange: (checked: boolean) => void;
};

/** One on/off setting: the words on the left, the switch on the right. The whole line is the target. */
export default function SettingToggle({ checked, label, help, onChange }: SettingToggleProps) {
  const helpId = useId();
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {help != null && <span id={helpId} className="block text-sm text-muted-foreground">{help}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-label={label} aria-describedby={help == null ? undefined : helpId} className="peer sr-only" />
      <span className="relative h-7 w-12 shrink-0 rounded-full border border-input bg-muted transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5.5 after:w-5.5 after:rounded-full after:bg-card after:shadow-sm after:transition-transform peer-checked:border-ocean-primary peer-checked:bg-ocean-primary peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring" />
    </label>
  );
}
