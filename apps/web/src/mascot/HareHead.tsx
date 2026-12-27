import Hare from "./Hare.tsx";
import type { HareMood, HareOutfit } from "./hareRig.ts";

const SIZES = {
  sm: { box: "h-10 w-10 pt-0.5", hare: "h-16" },
  md: { box: "h-18 w-18 pt-1.5", hare: "h-28" },
} as const;

type HareHeadProps = {
  mood?: HareMood;
  /** What it wears: glasses to teach (WiseLearn), its helper's outfit in WiseHelp. */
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
