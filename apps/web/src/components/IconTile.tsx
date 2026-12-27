import type { LucideIcon } from "lucide-react";

/** The rounded ochre square that carries the icon of a row or a card. Decorative: the text beside it names it. */
export default function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-attention-wash text-attention">
      <Icon className="h-5 w-5" />
    </span>
  );
}
