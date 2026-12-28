import { useEffect, useRef, useState } from "react";
import type { HareMood, HareOutfit, HareRig } from "./hareRig.ts";

type HareProps = {
  mood: HareMood;
  outfit?: HareOutfit;
  /** Sets the height; the box keeps the hare's proportions so nothing shifts when the drawing arrives. */
  className?: string;
};

/**
 * WiseMoney's hare. Decorative: whatever it says is always real text beside it. The drawing and its
 * movement come in their own chunk, after the first paint of the page that shows it.
 */
export default function Hare({ mood, outfit = "", className = "h-32" }: HareProps) {
  const host = useRef<HTMLSpanElement>(null);
  const [rig, setRig] = useState<HareRig | null>(null);

  useEffect(() => {
    let current: HareRig | null = null;
    let gone = false;
    void import("./hareRig.ts").then(({ HareRig: Rig }) => {
      if (gone || host.current == null) return;
      current = new Rig(host.current, true);
      setRig(current);
    }).catch(() => undefined); // Offline before it was cached: the page works without the drawing.
    return () => { gone = true; current?.dispose(); };
  }, []);

  useEffect(() => { rig?.wear(outfit); }, [rig, outfit]);
  useEffect(() => { rig?.react(mood); }, [rig, mood]);

  return <span ref={host} aria-hidden="true" className={`hare block aspect-[200/252] shrink-0 ${className}`} />;
}
