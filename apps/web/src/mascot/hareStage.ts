import { HareRig, type HarePose } from "./hareRig.ts";

/**
 * A small stage for the hare: a drawing around it whose named parts (`data-s`) can be placed, moved
 * and thrown. Every wait is an animation, so pausing or leaving a scene stops all of it at once.
 */
export const INDIGO = "#173f66";
export const OCHRE = "#e6a62f";
export const BLUE = "#0077b6";
export const GREEN = "#1f7a4d";
export const ALERT = "#c8641b";
export const PAPER = "#fffaf0";
export const LINE = "#ded6c3";

export const at = (x: number, y: number, content: string) => `<g transform="translate(${x} ${y})">${content}</g>`;
export const part = (name: string, content: string) => `<g data-s="${name}">${content}</g>`;

export const COIN = `<circle r="9" fill="${OCHRE}" stroke="#b97f17" stroke-width="1.5"/><path d="M0-5.5c3 2 3 9 0 11c-3-2-3-9 0-11zM0-3v6" fill="#fff3d0" stroke="#b97f17" stroke-width="1"/>`;
export const SPARKS = Array.from({ length: 10 }, (_, i) => `<path data-s="spark${i}" d="M0-6 2-2 6 0 2 2 0 6-2 2-6 0-2-2z" fill="${i % 2 === 0 ? OCHRE : "#fff3d0"}"/>`).join("");

/** Gestures, in the hare's own coordinates: its left hand is the one next to the phone. */
export const TAP: Partial<HarePose> = { lx: 48, ly: 162, lhx: 20, lhy: 148, hd: -8, px: -4.5, py: 1.5, lean: -5, mw: 9, mc: 4 };
export const WATCH: Partial<HarePose> = { lx: 54, ly: 172, lhx: 40, lhy: 158, hd: -6, px: -4, lean: -2, mo: 0.2, mw: 12, mc: 5 };
export const PROUD: Partial<HarePose> = { ...WATCH, mo: 0.55, mc: 6, rx: 152, ry: 170, rhx: 160, rhy: 146 };

export type Look = { x?: number; y?: number; scale?: number; scaleX?: number; scaleY?: number; turn?: number; opacity?: number; fill?: string; stroke?: string };
export const EASE = "cubic-bezier(.2,.8,.2,1)";
export const POP = "cubic-bezier(.3,1.7,.5,1)";

export type Point = { x: number; y: number };
const SPARK_COUNT = 10;

export function css(look: Look): Record<string, string> {
  const style: Record<string, string> = {};
  const { x = 0, y = 0, scale = 1, scaleX = scale, scaleY = scale, turn = 0, opacity, fill, stroke } = look;
  if (["x", "y", "scale", "scaleX", "scaleY", "turn"].some((key) => key in look)) style["transform"] = `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scaleX}, ${scaleY})`;
  if (opacity != null) style["opacity"] = String(opacity);
  if (fill != null) style["fill"] = fill;
  if (stroke != null) style["stroke"] = stroke;
  return style;
}

export class HareStage {
  protected readonly svg: SVGSVGElement;
  protected readonly rig: HareRig;
  protected readonly parts: Record<string, SVGElement> = {};
  protected readonly still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  protected gone = false;

  /** `drawing` holds a `hare` part for the hare, and SPARKS if the scene uses them. */
  constructor(host: HTMLElement, drawing: string) {
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.svg.setAttribute("viewBox", "0 0 336 306");
    this.svg.innerHTML = drawing;
    this.svg.querySelectorAll<SVGElement>("[data-s]").forEach((element) => { this.parts[element.dataset["s"]!] = element; });
    host.append(this.svg);
    this.rig = new HareRig(this.parts["hare"]!);
    this.sparksAway();
  }

  dispose() {
    this.gone = true;
    this.stopAll();
    this.rig.dispose();
    this.svg.remove();
  }

  protected put(name: string, look: Look) { Object.assign(this.parts[name]!.style, css(look)); }

  /** Moves a part from where it is to a new look, which it keeps. */
  protected to(name: string, look: Look, duration: number, { delay = 0, easing = EASE }: { delay?: number; easing?: string } = {}) {
    const element = this.parts[name]!;
    const now = getComputedStyle(element);
    const style = css(look);
    const from = Object.fromEntries(Object.keys(style).map((key) => [key, now.getPropertyValue(key)]));
    Object.assign(element.style, style);
    element.animate([from, style], { duration, delay, easing, fill: "backwards" });
  }

  /** Waits by animating nothing, so that pausing holds it and leaving the scene ends it. */
  protected async wait(duration: number) {
    if (this.gone) throw new Error("gone");
    await this.svg.animate([], { duration }).finished;
  }

  protected stopAll() { this.svg.getAnimations({ subtree: true }).forEach((animation) => animation.cancel()); }

  protected async throwCoin(from: { x: number; y: number }, to: { x: number; y: number }, duration = 480, name = "coin") {
    this.put(name, { opacity: 0 });
    const look = (point: { x: number; y: number }, turn: number, scale = 1) => css({ ...point, turn, scale }).transform!;
    const middle = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 46 };
    await this.parts[name]!.animate([
      { transform: look(from, 0), opacity: 1, easing: "cubic-bezier(.3,.6,.6,1)" },
      { transform: look(middle, 180), opacity: 1, easing: "cubic-bezier(.4,0,.8,.5)" },
      { transform: look(to, 360, 0.8), opacity: 1 },
    ], { duration }).finished;
  }

  protected sparksAway() { for (let i = 0; i < SPARK_COUNT; i += 1) this.put(`spark${i}`, { opacity: 0 }); }

  protected sparks() {
    for (let i = 0; i < SPARK_COUNT; i += 1) {
      const angle = (i / SPARK_COUNT) * Math.PI * 2;
      const far = 78 + (i % 3) * 16;
      this.parts[`spark${i}`]!.animate([
        { transform: css({ scale: 0.2 }).transform!, opacity: 1 },
        { transform: css({ x: Math.cos(angle) * far, y: Math.sin(angle) * far * 0.8, turn: 160, scale: 1.3 }).transform!, opacity: 1, offset: 0.7 },
        { transform: css({ x: Math.cos(angle) * far * 1.1, y: Math.sin(angle) * far + 18, turn: 220, scale: 0.4 }).transform!, opacity: 0 },
      ], { duration: 950 + (i % 4) * 120, easing: "cubic-bezier(.1,.7,.4,1)" });
    }
  }
}
