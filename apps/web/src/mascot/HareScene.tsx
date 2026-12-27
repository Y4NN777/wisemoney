import { useEffect, useRef, useState } from "react";
import type { HareScene as Scene, SceneName, SceneState } from "./hareScenes.ts";

type HareSceneProps = {
  scene: SceneName;
  state?: SceneState;
  /** Plays the scene again each time it changes: a choice made on the screen. */
  beat?: string | number | undefined;
  className?: string;
};

/** The hare acting out the step beside it. Decorative: the step is always said in real text. */
export default function HareScene({ scene, state = "calm", beat, className = "" }: HareSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Scene | null>(null);

  useEffect(() => {
    let current: Scene | null = null;
    let gone = false;
    void import("./hareScenes.ts").then(({ HareScene: Stage }) => {
      if (gone || host.current == null) return;
      current = new Stage(host.current, scene);
      setStage(current);
    }).catch(() => undefined); // Offline before it was cached: the page works without the drawing.
    return () => { gone = true; current?.dispose(); };
  }, [scene]);

  useEffect(() => { stage?.react(state); }, [stage, state]);
  const played = useRef(beat);
  useEffect(() => {
    if (beat === played.current) return;
    played.current = beat;
    stage?.replay();
  }, [stage, beat]);

  return <div ref={host} aria-hidden="true" className={`hare aspect-[336/306] ${className}`} />;
}
