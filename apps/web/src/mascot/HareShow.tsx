import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { HareShow as Show } from "./hareShow.ts";

/** The hare using WiseMoney, without a word (hareShow.ts), with a way to stop the movement (WCAG 2.2.2). */
export default function HareShow({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [paused, setPaused] = useState(false);
  const [still] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    let current: Show | null = null;
    let gone = false;
    void import("./hareShow.ts").then(({ HareShow: Scene }) => {
      if (gone || host.current == null) return;
      current = new Scene(host.current);
      setShow(current);
    }).catch(() => undefined); // Offline before it was cached: the page works without the drawing.
    return () => { gone = true; current?.dispose(); };
  }, []);

  const toggle = () => { show?.pause(!paused); setPaused(!paused); };

  return (
    <>
      <div ref={host} role="img" aria-label={t("keyUnlock.landing.show")} className={`hare aspect-[336/306] ${className}`} />
      {show != null && !still && (
        <button
          type="button"
          onClick={toggle}
          aria-label={t(paused ? "keyUnlock.landing.play" : "keyUnlock.landing.pause")}
          className="absolute bottom-3 right-2 grid h-11 w-11 place-items-center rounded-full text-white/80 hover:text-white"
        >
          {paused ? <Play className="h-5 w-5 fill-current" aria-hidden="true" /> : <Pause className="h-5 w-5 fill-current stroke-0" aria-hidden="true" />}
        </button>
      )}
    </>
  );
}
