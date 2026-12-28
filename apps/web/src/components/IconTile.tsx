import type { LucideIcon } from "lucide-react";

/** The rounded ochre square that carries the icon of a row or a card. Decorative: the text beside it names it. */
export default function IconTile({ icon: Icon, large = false }: { icon: LucideIcon; large?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-md bg-attention-wash text-attention ${large ? "h-12 w-12" : "h-10 w-10"}`}>
      <Icon className={large ? "h-6 w-6" : "h-5 w-5"} />
    </span>
  );
}
