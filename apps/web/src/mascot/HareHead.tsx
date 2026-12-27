import Hare from "./Hare.tsx";
import type { HareMood, HareOutfit } from "./hareRig.ts";

const SIZES = {
  sm: { box: "h-11 w-11 pt-0.5", hare: "h-14" },
  md: { box: "h-18 w-18 pt-1.5", hare: "h-28" },
  /** Down to the chest, so the jacket or the coat shows. */
  bust: { box: "h-18 w-18 pt-1.5", hare: "h-20" },
  portrait: { box: "h-28 w-28 pt-2", hare: "h-32" },
} as const;

type HareHeadProps = {
  mood?: HareMood;
  /** What it wears: glasses and a jacket to teach (WiseLearn), a white coat and a headset in WiseHelp. */
  outfit?: HareOutfit;
  size?: keyof typeof SIZES;
  className?: string;
};

/** Only the hare's head, for the screens seen often. Decorative, like the drawing it holds. */
export default function HareHead({ mood = "rest", outfit = "", size = "md", className = "" }: HareHeadProps) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 justify-center overflow-hidden rounded-full bg-hare-stage ${SIZES[size].box} ${className}`}>
      <Hare mood={mood} outfit={outfit} className={SIZES[size].hare} />
    </span>
  );
}
