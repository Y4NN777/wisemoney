import Hare from "./Hare.tsx";
import type { HareMood } from "./hareRig.ts";

/** Only the hare's head, for the screens seen often. Decorative, like the drawing it holds. */
export default function HareHead({ mood = "rest", className = "" }: { mood?: HareMood; className?: string }) {
  return (
    <span aria-hidden="true" className={`flex h-18 w-18 shrink-0 justify-center overflow-hidden rounded-full bg-hare-stage pt-1.5 ${className}`}>
      <Hare mood={mood} className="h-28" />
    </span>
  );
}
