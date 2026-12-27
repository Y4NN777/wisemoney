import { HareRig, type HarePose } from "./hareRig.ts";

/**
 * The arrival page's silent demonstration: the hare uses WiseMoney on a phone. It says an expense and
 * the line is noted, fills its budgets, spots the one that runs over and rebalances it, then puts its
 * glasses on and learns. No word and no figure, so it reads the same in every language and promises
 * nothing. The pointer takes part: a tap drops a coin for the hare to catch, a tap on the phone goes
 * to the next scene. Every wait is an animation, so pausing or leaving a scene stops all of it at once.
 */
const ICONS = {
  meal: '<path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9ZM7 21h10M19.5 12 22 6M16.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62M11.25 3c.27.1.8.53.74 1.36-.05.83-.93 1.2-.98 2.02-.06.78.33 1.24.72 1.62"/>',
  moto: '<path d="m18 14-1-3M3 9l6 2a2 2 0 0 1 2-2h2a2 2 0 0 1 1.99 1.81M8 17h3a1 1 0 0 0 1-1 6 6 0 0 1 6-6 1 1 0 0 0 1-1v-.75A5 5 0 0 0 17 5"/><circle cx="19" cy="17" r="3"/><circle cx="5" cy="17" r="3"/>',
  phone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
} as const;
type Icon = keyof typeof ICONS;

const INDIGO = "#173f66";
const OCHRE = "#e6a62f";
const BLUE = "#0077b6";
const GREEN = "#1f7a4d";
const ALERT = "#c8641b";
const PAPER = "#fffaf0";
const LINE = "#ded6c3";

const tile = (icon: Icon) => `<rect width="24" height="24" rx="7" fill="#fbf0d9"/><g transform="translate(4 4) scale(.667)" fill="none" stroke="${INDIGO}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</g>`;
const at = (x: number, y: number, content: string) => `<g transform="translate(${x} ${y})">${content}</g>`;
const part = (name: string, content: string) => `<g data-s="${name}">${content}</g>`;

const noted = (index: number, icon: Icon, width: number) => at(14, 66 + index * 33, part(`row${index}`,
  `${tile(icon)}<rect x="32" y="5" width="${width}" height="5" rx="2.5" fill="${INDIGO}"/><rect x="32" y="15" width="${width - 12}" height="4" rx="2" fill="${LINE}"/><rect x="78" y="8" width="18" height="6" rx="3" fill="${ALERT}"/>`));
const budget = (index: number, icon: Icon) => at(14, 70 + index * 44, part(`budget${index}`,
  `${tile(icon)}<rect x="32" y="6" width="64" height="12" rx="6" fill="${LINE}"/><svg x="32" y="6" width="64" height="12"><rect data-s="fill${index}" width="64" height="12" rx="6" fill="${BLUE}"/></svg>`));
const choice = (index: number, width: number) => at(62, 126 + index * 30, part(`choice${index}`,
  `<rect x="-48" y="-11" width="96" height="24" rx="8" fill="${LINE}"/><rect data-s="key${index}" x="-48" y="-13" width="96" height="24" rx="8" fill="#fff" stroke="${LINE}" stroke-width="2"/><rect data-s="word${index}" x="-38" y="-3" width="${width}" height="5" rx="2.5" fill="${INDIGO}"/>`));

const COIN = `<circle r="9" fill="${OCHRE}" stroke="#b97f17" stroke-width="1.5"/><path d="M0-5.5c3 2 3 9 0 11c-3-2-3-9 0-11zM0-3v6" fill="#fff3d0" stroke="#b97f17" stroke-width="1"/>`;
const WAVES = [0, 1, 2].map((i) => `<path data-s="wave${i}" d="M0-14a17 17 0 0 0 0 28" fill="none" stroke="#fff3d0" stroke-width="4" stroke-linecap="round"/>`).join("");
const VOICE = [-36, -29, -22, 22, 29, 36].map((x, i) => `<rect data-s="voice${i}" x="${x - 1.5}" y="-8" width="3" height="16" rx="1.5" fill="${BLUE}"/>`).join("");
const SPARKS = Array.from({ length: 10 }, (_, i) => `<path data-s="spark${i}" d="M0-6 2-2 6 0 2 2 0 6-2 2-6 0-2-2z" fill="${i % 2 === 0 ? OCHRE : "#fff3d0"}"/>`).join("");

const STAGE = `
<ellipse cx="78" cy="288" rx="52" ry="7" fill="#082f49" opacity=".3"/>
${at(16, 50, `<g data-s="phone" cursor="pointer"><g transform="rotate(-4 62 115)">
  <rect width="124" height="232" rx="20" fill="#0b1a26"/><rect x="6" y="6" width="112" height="220" rx="15" fill="${PAPER}"/>
  <rect x="14" y="16" width="96" height="38" rx="10" fill="${INDIGO}"/><rect x="23" y="24" width="28" height="4" rx="2" fill="#fff" opacity=".6"/><rect data-s="total" x="23" y="34" width="56" height="9" rx="4.5" fill="#fff"/>
  ${part("say", at(62, 208, `<circle r="12" fill="${BLUE}"/><path d="M0-6.5a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 1-5 0v-3A2.5 2.5 0 0 1 0-6.5zM-5-1.5a5 5 0 0 0 10 0M0 3.5v3" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>${VOICE}`) + noted(0, "meal", 40) + noted(1, "phone", 34) + noted(2, "moto", 38) + noted(3, "meal", 30))}
  ${part("budgets", budget(0, "meal") + budget(1, "moto") + budget(2, "phone"))}
  ${part("lesson", `${at(62, 84, `<circle r="14" fill="${OCHRE}"/><path d="M-4-3.5a4 4 0 1 1 5.5 3.7C0 1 0 2 0 3M0 7v.1" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`)}${choice(0, 44)}${choice(1, 58)}${choice(2, 36)}${at(102, 155, part("tick", `<circle r="10" fill="${GREEN}"/><path d="m-4.5 0 3 3 6-6" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`))}`)}
</g></g>`)}
<svg x="122" y="46" width="200" height="252" overflow="visible" data-s="hare"></svg>
${at(302, 262, part("plant", `<path d="M0 0c-2-14 2-22 0-34" fill="none" stroke="#6fbf73" stroke-width="4" stroke-linecap="round"/><path d="M0-14c-14 2-18-6-18-12 10-1 17 3 18 12zM0-20c1-11 9-15 18-14 0 9-7 15-18 14z" fill="#6fbf73"/>${at(0, -38, part("flower", `<g fill="${OCHRE}"><circle cy="-7" r="6"/><circle cx="7" cy="-1" r="6"/><circle cx="4" cy="7" r="6"/><circle cx="-4" cy="7" r="6"/><circle cx="-7" cy="-1" r="6"/></g><circle r="5" fill="#73301f"/>`))}`))}
${at(302, 262, part("pot", `<path d="M-19-2h38c0 17-8 26-19 26s-19-9-19-26z" fill="#c47a35"/><path d="M-17 6h34" stroke="#73301f" stroke-width="4" stroke-dasharray="4 4"/><rect x="-21" y="-6" width="42" height="7" rx="3.5" fill="#e0a45c"/>`))}
${at(176, 170, part("waves", WAVES))}
${at(286, 62, part("idea", `<circle r="21" fill="#fff3d0"/><circle cx="-19" cy="24" r="5" fill="#fff3d0"/><circle cx="-27" cy="35" r="3" fill="#fff3d0"/><g transform="translate(-13 -13) scale(1.08)" fill="${OCHRE}" stroke="${INDIGO}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5zM9 18h6M10 22h4"/></g>`))}
${part("coin", COIN)}${part("gift", COIN)}${at(212, 120, SPARKS)}`;

/** Gestures, in the hare's own coordinates: its left hand is the one next to the phone. */
const SPEAK: Partial<HarePose> = { lx: 50, ly: 168, lhx: 44, lhy: 136, hd: -7, px: -4, lean: -2, bl: -2, br: -2 };
const TAP: Partial<HarePose> = { lx: 48, ly: 162, lhx: 20, lhy: 148, hd: -8, px: -4.5, py: 1.5, lean: -5, mw: 9, mc: 4 };
const WATCH: Partial<HarePose> = { lx: 54, ly: 172, lhx: 40, lhy: 158, hd: -6, px: -4, lean: -2, mo: 0.2, mw: 12, mc: 5 };
const CATCH: Partial<HarePose> = { lx: 40, ly: 158, lhx: 42, lhy: 104, rx: 160, ry: 158, rhx: 158, rhy: 104, py: -4, mo: 0.7, mw: 13, mc: 5, bl: -4, br: -4 };
const PROUD: Partial<HarePose> = { ...WATCH, mo: 0.55, mc: 6, rx: 152, ry: 170, rhx: 160, rhy: 146 };

type Look = { x?: number; y?: number; scale?: number; scaleX?: number; scaleY?: number; turn?: number; opacity?: number; fill?: string; stroke?: string };
const HAND = { x: 146, y: 196 };
const POT = { x: 302, y: 254 };
const SCREENS = ["say", "budgets", "lesson"] as const;
const EASE = "cubic-bezier(.2,.8,.2,1)";
const POP = "cubic-bezier(.3,1.7,.5,1)";
const SPARK_COUNT = 10;
const ROW_COUNT = 4;
const VOICE_BARS = 6;

function css(look: Look): Record<string, string> {
  const style: Record<string, string> = {};
  const { x = 0, y = 0, scale = 1, scaleX = scale, scaleY = scale, turn = 0, opacity, fill, stroke } = look;
  if (["x", "y", "scale", "scaleX", "scaleY", "turn"].some((key) => key in look)) style["transform"] = `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scaleX}, ${scaleY})`;
  if (opacity != null) style["opacity"] = String(opacity);
  if (fill != null) style["fill"] = fill;
  if (stroke != null) style["stroke"] = stroke;
  return style;
}

export class HareShow {
  private readonly svg: SVGSVGElement;
  private readonly rig: HareRig;
  private readonly parts: Record<string, SVGElement> = {};
  private readonly still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly scenes = [() => this.greet(), () => this.say(), () => this.budget(), () => this.rebalance(), () => this.learn()];
  private screen: (typeof SCREENS)[number] | null = null;
  private gone = false;
  private catching = false;
  private plantSize = 0.45;

  constructor(host: HTMLElement) {
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.svg.setAttribute("viewBox", "0 0 336 306");
    this.svg.innerHTML = STAGE;
    this.svg.querySelectorAll<SVGElement>("[data-s]").forEach((element) => { this.parts[element.dataset["s"]!] = element; });
    host.append(this.svg);
    this.rig = new HareRig(this.parts["hare"]!);
    for (const name of ["waves", "idea", "coin", "gift", "flower", "tick"]) this.put(name, { opacity: 0 });
    for (let i = 0; i < VOICE_BARS; i += 1) this.put(`voice${i}`, { scaleY: 0.25 });
    this.put("plant", { scale: this.plantSize });
    this.sparksAway();
    if (this.still) this.poster();
    else {
      this.svg.addEventListener("pointerdown", this.onTap);
      void this.play();
    }
  }

  dispose() {
    this.gone = true;
    this.stopAll();
    this.rig.dispose();
    this.svg.remove();
  }

  pause(paused: boolean) {
    for (const animation of this.svg.getAnimations({ subtree: true })) {
      if (paused) animation.pause(); else animation.play();
    }
    if (paused) this.rig.paused = true; else this.rig.resume();
  }

  /** Without movement: the budgets, one of them rebalanced, and the hare showing them. */
  private poster() {
    this.show("budgets");
    [0.55, 0.45, 0.8].forEach((level, index) => this.put(`fill${index}`, { scaleX: level }));
    this.put("plant", { scale: 1 });
    this.put("flower", { opacity: 1 });
    this.rig.act(PROUD);
  }

  private async play() {
    for (let index = 0; !this.gone; index = (index + 1) % this.scenes.length) {
      try {
        await this.scenes[index]!();
      } catch {
        // The scene was left early: the next one sets everything it needs.
      }
    }
  }

  private put(name: string, look: Look) { Object.assign(this.parts[name]!.style, css(look)); }

  /** Moves a part from where it is to a new look, which it keeps. */
  private to(name: string, look: Look, duration: number, { delay = 0, easing = EASE }: { delay?: number; easing?: string } = {}) {
    const element = this.parts[name]!;
    const now = getComputedStyle(element);
    const style = css(look);
    const from = Object.fromEntries(Object.keys(style).map((key) => [key, now.getPropertyValue(key)]));
    Object.assign(element.style, style);
    element.animate([from, style], { duration, delay, easing, fill: "backwards" });
  }

  /** Waits by animating nothing, so that pausing holds it and leaving the scene ends it. */
  private async wait(duration: number) {
    if (this.gone) throw new Error("gone");
    await this.svg.animate([], { duration }).finished;
  }

  private stopAll() { this.svg.getAnimations({ subtree: true }).forEach((animation) => animation.cancel()); }

  private show(screen: (typeof SCREENS)[number]) {
    for (const name of SCREENS) {
      const shown = name === screen;
      if (shown && this.screen === name) continue;
      this.parts[name]!.style.display = shown ? "" : "none";
      if (shown && !this.still) { this.put(name, { x: 14, opacity: 0 }); this.to(name, { x: 0, opacity: 1 }, 320); }
    }
    this.screen = screen;
    for (const name of ["waves", "idea", "coin", "tick"]) this.put(name, { opacity: 0 });
  }

  private press() {
    this.to("phone", { scale: 0.985 }, 90);
    this.to("phone", { scale: 1 }, 260, { delay: 90, easing: POP });
  }

  private async throwCoin(from: { x: number; y: number }, to: { x: number; y: number }, duration = 480, name = "coin") {
    this.put(name, { opacity: 0 });
    const look = (point: { x: number; y: number }, turn: number, scale = 1) => css({ ...point, turn, scale }).transform!;
    const middle = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 46 };
    await this.parts[name]!.animate([
      { transform: look(from, 0), opacity: 1, easing: "cubic-bezier(.3,.6,.6,1)" },
      { transform: look(middle, 180), opacity: 1, easing: "cubic-bezier(.4,0,.8,.5)" },
      { transform: look(to, 360, 0.8), opacity: 1 },
    ], { duration }).finished;
  }

  /** The phone listens: the bars beside its microphone move with the voice. */
  private voice() {
    for (let i = 0; i < VOICE_BARS; i += 1) {
      this.parts[`voice${i}`]!.animate([0.25, 1, 0.4, 0.8, 0.3, 0.9, 0.25].map((level, step) => ({ transform: css({ scaleY: (step + i) % 2 === 0 ? level : 1.1 - level }).transform! })), { duration: 760 });
    }
  }

  private sparksAway() { for (let i = 0; i < SPARK_COUNT; i += 1) this.put(`spark${i}`, { opacity: 0 }); }

  private sparks() {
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

  private grow(size: number) {
    this.plantSize = size;
    this.to("plant", { scale: size }, 700, { easing: POP });
  }

  private async greet() {
    this.rig.wear("");
    this.show("say");
    for (let i = 0; i < ROW_COUNT; i += 1) this.put(`row${i}`, { opacity: i === 0 ? 1 : 0 });
    this.to("flower", { opacity: 0, scale: 0.2 }, 300);
    this.grow(0.45);
    this.rig.react("hello");
    await this.wait(2300);
  }

  /** Say it and it is noted: once for the phone credit, once for the moto, once for a meal. */
  private async say() {
    this.rig.wear("");
    this.show("say");
    for (let i = 0; i < ROW_COUNT; i += 1) this.put(`row${i}`, { opacity: i === 0 ? 1 : 0 });
    this.put("total", { scaleX: 1 });
    for (let row = 1; row < ROW_COUNT; row += 1) {
      this.rig.act(SPEAK, 0.75);
      this.put("waves", { opacity: 1 });
      for (let i = 0; i < 3; i += 1) {
        this.parts[`wave${i}`]!.animate([
          { opacity: 0, transform: css({ x: 4, scale: 0.5 }).transform! },
          { opacity: 1, transform: css({ x: -14, scale: 0.8 }).transform!, offset: 0.4 },
          { opacity: 0, transform: css({ x: -36, scale: 1.1 }).transform! },
        ], { duration: 520, delay: i * 130, fill: "both" });
      }
      this.voice();
      await this.wait(780);
      this.put(`row${row}`, { x: 46, scale: 0.7, opacity: 0 });
      this.to(`row${row}`, { x: 0, scale: 1, opacity: 1 }, 380, { easing: POP });
      this.press();
      this.rig.act(WATCH);
      await this.wait(520);
    }
    this.rig.act(PROUD);
    this.rig.jump();
    await this.wait(900);
  }

  /** Each budget gets its coins; the last one runs over. */
  private async budget() {
    this.rig.wear("");
    this.show("budgets");
    for (let i = 0; i < 3; i += 1) this.put(`fill${i}`, { scaleX: 0.02, fill: BLUE });
    await this.wait(420);
    for (const [index, level] of [[0, 0.35], [1, 0.45], [2, 0.6], [2, 1]] as const) {
      this.rig.act(TAP);
      await this.throwCoin(HAND, { x: 92, y: 132 + index * 44 });
      this.press();
      this.to(`fill${index}`, { scaleX: level }, 420, { easing: POP });
      this.rig.act(WATCH);
      await this.wait(190);
    }
    this.to("fill2", { fill: ALERT }, 200);
    await this.wait(250);
  }

  /** It notices, it thinks, it moves money from the calm budget to the one that ran over. */
  private async rebalance() {
    this.rig.wear("");
    this.show("budgets");
    [0.35, 0.45, 1].forEach((level, index) => this.put(`fill${index}`, { scaleX: level, fill: index === 2 ? ALERT : BLUE }));
    this.rig.react("warn");
    this.parts["budget2"]!.animate([0, -4, 4, -3, 3, 0].map((x) => ({ transform: `translate(${x}px, 0)` })), { duration: 420 });
    await this.wait(1100);
    this.rig.react("think");
    await this.wait(1300);
    this.put("idea", { scale: 0.2, opacity: 0 });
    this.to("idea", { scale: 1, opacity: 1 }, 420, { easing: POP });
    this.rig.act({ ...PROUD, py: -4, px: 3 });
    this.rig.jump();
    await this.wait(900);
    this.to("idea", { scale: 0.6, opacity: 0 }, 260);
    this.rig.act(TAP);
    await this.wait(260);
    this.to("fill0", { scaleX: 0.6 }, 600);
    await this.throwCoin({ x: 92, y: 132 }, { x: 92, y: 220 }, 620);
    this.press();
    this.to("fill2", { scaleX: 0.72, fill: BLUE }, 520, { easing: POP });
    this.rig.act(PROUD);
    await this.wait(420);
    await this.throwCoin(HAND, POT, 700);
    this.grow(0.75);
    this.rig.jump();
    await this.wait(900);
  }

  /** Glasses on, one question, one good answer, and the plant flowers. */
  private async learn() {
    this.show("lesson");
    this.rig.wear("learn");
    for (let i = 0; i < 3; i += 1) {
      this.put(`key${i}`, { fill: "#fff", stroke: LINE });
      this.put(`word${i}`, { fill: INDIGO });
      this.put(`choice${i}`, { opacity: 0, y: 12 });
      this.to(`choice${i}`, { opacity: 1, y: 0 }, 300, { delay: 180 + i * 110 });
    }
    this.put("tick", { scale: 0.2, opacity: 0 });
    this.rig.react("think");
    await this.wait(1700);
    this.rig.act(TAP);
    await this.wait(330);
    this.press();
    this.to("key1", { fill: "#e7f4ec", stroke: GREEN }, 160);
    this.to("tick", { scale: 1, opacity: 1 }, 360, { easing: POP });
    await this.wait(260);
    this.rig.react("bravo");
    this.sparks();
    this.grow(1);
    this.put("flower", { scale: 0.2, opacity: 0 });
    this.to("flower", { scale: 1, opacity: 1 }, 520, { delay: 380, easing: POP });
    await this.wait(2500);
  }

  private readonly onTap = (event: PointerEvent) => {
    const target = event.target as Element;
    if (this.rig.paused) return;
    if (this.parts["phone"]!.contains(target)) { this.stopAll(); return; }
    // The hare itself answers a tap with a hop of its own.
    if (this.catching || this.parts["hare"]!.contains(target)) return;
    const matrix = this.svg.getScreenCTM();
    if (matrix == null) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    void this.catchCoin(point);
  };

  private async catchCoin(from: { x: number; y: number }) {
    this.catching = true;
    try {
      this.rig.act(CATCH);
      this.rig.jump();
      await this.throwCoin(from, { x: 222, y: 128 }, 420, "gift");
      this.rig.act(PROUD);
      await this.throwCoin({ x: 222, y: 128 }, POT, 520, "gift");
      this.parts["pot"]!.animate([{ transform: "scale(1)" }, { transform: "scale(1.12, .9)" }, { transform: "scale(1)" }], { duration: 260 });
      this.grow(Math.min(1.25, this.plantSize + 0.08));
    } catch {
      // Left the scene while the coin was in the air.
    } finally {
      this.catching = false;
    }
  }
}
