import type { HareMood, HarePose } from "./hareRig.ts";
import { ALERT, at, BLUE, css, EASE, GREEN, HareStage, INDIGO, LINE, OCHRE, PAPER, part, POP, PROUD, SPARKS, TAP, WATCH, type Point } from "./hareStage.ts";

/**
 * One wordless scene per step of the setup, the opening, the ways back in and the first things to do. It plays once, in under
 * five seconds (WCAG 2.2.2), then the hare simply stays alive beside what it did; a tap on the drawing
 * or a choice on the screen plays it again. With reduced motion only the last picture is shown.
 */
export type SceneName = "currency" | "write" | "remember" | "hideKey" | "device" | "open" | "search" | "findKey" | "careful" | "restore" | "accounts" | "expense" | "budget";
/** What just happened on the screen, on top of the scene. */
export type SceneState = "calm" | "wrong" | "bravo";

const OCHRE_DARK = "#b97f17";
const CREAM = "#fff3d0";
const CLAY = "#c47a35";
const EARTH = "#73301f";

const stroke = (d: string, color: string, width: number) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shadow = (x: number, rx: number) => `<ellipse cx="${x}" cy="289" rx="${rx}" ry="6" fill="#082f49" opacity=".3"/>`;
const hare = (x: number) => `<svg x="${x}" y="46" width="200" height="252" overflow="visible" data-s="hare"></svg>`;

const money = (name: string, sign: string) => part(name, `<circle r="16" fill="${OCHRE}" stroke="${OCHRE_DARK}" stroke-width="2.5"/><circle r="11.5" fill="none" stroke="${CREAM}" stroke-width="1.2" opacity=".8"/>${stroke(sign, INDIGO, 2.8)}`);
const COINS = money("coin0", "M-3 7V-6.500H5M-3 0H3") + money("coin1", "M5-4.500a6 6 0 1 0 0 9M-7-1.500H2M-7 2H1") + money("coin2", "M4.500-3.500c-1-3-9-3-9 .5 0 3.500 9 2 9 5.500 0 3.500-8 3.500-9.500.5M0-8.500v17");
const KEY = `<circle r="13" fill="none" stroke="${OCHRE_DARK}" stroke-width="10"/><circle r="13" fill="none" stroke="${OCHRE}" stroke-width="6.500"/>${stroke("M0 15V52M0 40H11M0 50H14", OCHRE_DARK, 10)}${stroke("M0 15V52M0 40H11M0 50H14", OCHRE, 6.5)}`;
const POT = `<path d="M-44-62C-62-40-56 4-26 8H26C56 4 62-40 44-62Z" fill="${CLAY}"/><path d="M-53-30C-20-20 20-20 53-30" fill="none" stroke="${EARTH}" stroke-width="6" stroke-dasharray="7 6"/><path d="M-52-14C-20-4 20-4 52-14" fill="none" stroke="${OCHRE}" stroke-width="3"/><ellipse cy="-62" rx="44" ry="8" fill="${EARTH}"/>`;
const LID = `<path d="M-48 0C-40-16 40-16 48 0Q0 10-48 0Z" fill="#e0a45c"/><circle cy="-15" r="6" fill="${EARTH}"/>`;
const TICK = `<circle r="15" fill="${GREEN}"/>${stroke("m-6.500 0 4.500 4.500 8.500-9", "#fff", 3.6)}`;
const PHONE = (screen: string) => part("phone", `<g transform="rotate(-4 62 105)"><rect width="124" height="212" rx="20" fill="#0b1a26"/><rect x="6" y="6" width="112" height="200" rx="15" fill="${PAPER}"/>${screen}</g>`);
const FINGERPRINT = `<g data-s="print">${stroke("M-20 6c-2-26 10-30 20-30s22 5 20 30M-12 14c-3-22 4-29 12-29s15 6 12 28M-4 18c-2-18 0-24 4-24s7 6 4 24M0 4v16", BLUE, 3.6)}</g>`;
const PENCIL = `<path d="M0 0 5-11 30-36 38-28 13-3Z" fill="${OCHRE}"/><path d="M0 0 5-11 13-3Z" fill="${CREAM}"/><path d="M0 0 2-5 5-2Z" fill="${INDIGO}"/><path d="m30-36 5-5q4-3 7 0t1 7l-5 6z" fill="${ALERT}"/>`;
const QUESTION = (color: string) => `${stroke("M-9-9a9.500 9.500 0 1 1 13 9C0 2 0 5 0 8", color, 6)}<circle cy="18" r="3.600" fill="${color}"/>`;
const BUBBLE = (inside: string) => `<circle r="34" fill="${CREAM}"/><circle cx="-29" cy="38" r="7" fill="${CREAM}"/><circle cx="-41" cy="54" r="4" fill="${CREAM}"/>${inside}`;
const BULB = `<g transform="translate(-19 -19) scale(1.580)" fill="${OCHRE}" stroke="${INDIGO}" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.500-2.500 1-.9 1.500-2.200 1.500-3.500A6 6 0 0 0 6 8c0 1 .2 2.200 1.500 3.500.7.7 1.300 1.500 1.500 2.500zM9 18h6M10 22h4"/></g>`;
const sheet = (lines: number, name: string) => `<rect width="100" height="142" rx="10" fill="${LINE}" transform="translate(4 5)"/><rect width="100" height="142" rx="10" fill="${PAPER}"/>${Array.from({ length: lines }, (_, i) =>
  `<circle cx="17" cy="${27 + i * 29}" r="4" fill="${OCHRE}"/>${at(29, 23 + i * 29, `<rect data-s="${name}${i}" width="${[58, 44, 54, 40][i]}" height="8" rx="4" fill="${INDIGO}"/>`)}`).join("")}`;
const file = part("file", `<path d="M-17-22H8L18-12V22H-17Z" fill="${PAPER}" stroke="${INDIGO}" stroke-width="3" stroke-linejoin="round"/>${stroke("M8-22v10h10M-8-2H9M-8 8H9", INDIGO, 3)}`);
const LOCK = `<g data-s="shackle">${stroke("M-22 0V-24a22 22 0 0 1 44 0V0", "#0b1a26", 11)}${stroke("M-22 0V-24a22 22 0 0 1 44 0V0", LINE, 7)}</g><rect x="-42" y="-6" width="84" height="70" rx="16" fill="${OCHRE}"/><rect x="-42" y="46" width="84" height="8" fill="${EARTH}" opacity=".35"/><circle cy="22" r="8" fill="${INDIGO}"/><path d="M-4 24h8l3 18h-14z" fill="${INDIGO}"/>`;

const PLACES = [
  `<rect x="-20" y="-12" width="40" height="24" rx="4" fill="${GREEN}"/><circle r="6.500" fill="${CREAM}"/><path d="M-15-7h.1M15 7h.1" stroke="${CREAM}" stroke-width="3" stroke-linecap="round"/>`,
  `<rect x="-12" y="-20" width="24" height="40" rx="5" fill="${INDIGO}"/><rect x="-8.500" y="-15" width="17" height="27" rx="2" fill="#9fd3ef"/>`,
  `<path d="M-21-6 0-19 21-6Z" fill="${INDIGO}"/><path d="M-14-3V12M-5-3V12M5-3V12M14-3V12" stroke="${INDIGO}" stroke-width="5"/><rect x="-21" y="13" width="42" height="6" rx="2" fill="${INDIGO}"/>`,
];
const PLACE_GAP = 72;
const SHELF = PLACES.map((icon, i) => at(18, 72 + i * PLACE_GAP, part(`place${i}`, `<rect width="112" height="62" rx="14" fill="${LINE}" transform="translate(3 4)"/><rect width="112" height="62" rx="14" fill="${PAPER}"/>${at(36, 31, icon)}${at(86, 31, `<circle r="15" fill="none" stroke="${LINE}" stroke-width="2.500" stroke-dasharray="4 5"/>${part(`ok${i}`, TICK)}`)}`))).join("");
const BREAD = `<g transform="rotate(-14)"><rect x="-46" y="-15" width="92" height="30" rx="15" fill="#c98a3d"/><rect x="-46" y="-15" width="92" height="22" rx="11" fill="#e0a45c"/>${stroke("M-25-8l9 9M-6-9l9 9M13-9l9 9", CREAM, 4)}</g>`;
const JAR_LIMIT = 78;
const JAR = `<rect x="-46" y="-132" width="92" height="132" rx="20" fill="#fff" opacity=".18"/>${at(0, -7, part("level", `<rect x="-39" y="-100" width="78" height="100" rx="13" fill="${OCHRE}"/>`))}<rect x="-46" y="-132" width="92" height="132" rx="20" fill="none" stroke="${PAPER}" stroke-width="6"/><ellipse cy="-133" rx="43" ry="8" fill="${EARTH}" stroke="${PAPER}" stroke-width="5"/>${at(0, -7 - JAR_LIMIT, part("limit", `${stroke("M-56 0H56", ALERT, 5)}<circle cx="-56" r="6" fill="${ALERT}"/><circle cx="56" r="6" fill="${ALERT}"/>`))}`;

/** Beside the hare (its left hand is next to the object), or alone in the middle. */
const BESIDE = 122;
const MIDDLE = 68;
/** Its paw when it holds something up. */
const RAISED: Point = { x: 148, y: 158 };
const HOLD_UP: Partial<HarePose> = { lx: 44, ly: 160, lhx: 28, lhy: 118, hd: -6, px: -4, py: -2, lean: -2, mo: 0.4, mw: 13, mc: 5 };
const CALM: Partial<HarePose> = { ...WATCH, mo: 0, hd: -3 };
const JUGGLE: Partial<HarePose> = { lx: 42, ly: 176, lhx: 28, lhy: 150, rx: 158, ry: 176, rhx: 172, rhy: 150, py: -4, mo: 0.35, mw: 12, mc: 5, bl: -3, br: -3 };
const PEER: Partial<HarePose> = { lx: 50, ly: 172, lhx: 56, lhy: 108, bl: 2, br: 2, mw: 8, mc: 0 };
const GUARD: Partial<HarePose> = { lx: 44, ly: 172, lhx: 24, lhy: 158, rx: 156, ry: 172, rhx: 176, rhy: 158, bl: -4, br: -4, bt: -3, mw: 7, mc: -1, mo: 0.15, el: -16, er: 16 };

const PILE: readonly Point[] = [{ x: 44, y: 272 }, { x: 80, y: 272 }, { x: 62, y: 242 }];
/** The lid off the pot, resting against its side. */
const LEANING: Point = { x: 26, y: 246 };
const LEAN = -66;
const LINE_COUNT = 4;
/** What the jar holds in the end, just under its line. */
const JAR_LEVELS = [0.22, 0.46, 0.7] as const;

type Scene = {
  drawing: string;
  /** The picture the scene ends on, and all there is under reduced motion. */
  end: Record<string, Parameters<typeof css>[0]>;
  pose: Partial<HarePose> | HareMood;
};
const written = Object.fromEntries(Array.from({ length: LINE_COUNT }, (_, i) => [`line${i}`, { scaleX: 1 }]));
const onlyFirstLine = Object.fromEntries(Array.from({ length: LINE_COUNT }, (_, i) => [`line${i}`, { scaleX: i === 0 ? 1 : 0 }]));
const SCENES: Record<SceneName, Scene> = {
  accounts: { drawing: shadow(76, 50) + SHELF + hare(BESIDE) + money("coin", "M-3 7V-6.500H5M-3 0H3"), end: { coin: { opacity: 0 }, ok0: { opacity: 1, scale: 1 }, ok1: { opacity: 1, scale: 1 }, ok2: { opacity: 1, scale: 1 } }, pose: PROUD },
  expense: { drawing: shadow(76, 50) + at(24, 138, `<g transform="rotate(-5 50 70)">${sheet(LINE_COUNT, "line")}</g>`) + at(74, 104, part("bread", BREAD)) + hare(BESIDE) + part("pencil", PENCIL) + money("coin", "M-3 7V-6.500H5M-3 0H3"), end: { ...onlyFirstLine, coin: { opacity: 0 }, pencil: { x: 112, y: 262, opacity: 1 } }, pose: PROUD },
  budget: { drawing: shadow(76, 54) + money("coin", "M-3 7V-6.500H5M-3 0H3") + at(76, 284, JAR) + hare(BESIDE), end: { coin: { opacity: 0 }, level: { scaleY: JAR_LEVELS[2] }, limit: { scale: 1 } }, pose: PROUD },
  currency: { drawing: hare(MIDDLE + 24) + COINS, end: { coin0: { ...PILE[0]!, turn: 0 }, coin1: { ...PILE[1]!, turn: 0 }, coin2: { ...PILE[2]!, turn: 0 } }, pose: "kind" },
  write: { drawing: shadow(76, 50) + at(24, 138, `<g transform="rotate(-5 50 70)">${sheet(LINE_COUNT, "line")}</g>`) + hare(BESIDE) + part("pencil", PENCIL), end: { ...written, pencil: { x: 112, y: 262, opacity: 1 } }, pose: PROUD },
  remember: { drawing: hare(MIDDLE - 14) + at(268, 66, part("bubble", BUBBLE(`${part("question", QUESTION(BLUE))}${part("known", TICK)}`))), end: { bubble: { opacity: 1, scale: 1 }, question: { opacity: 1 }, known: { opacity: 0 } }, pose: "think" },
  hideKey: { drawing: shadow(76, 54) + part("key", KEY) + at(76, 282, part("pot", POT)) + part("lid", LID) + hare(BESIDE), end: { key: { x: 76, y: 210, opacity: 0 }, lid: { x: 76, y: 219, turn: 0 } }, pose: PROUD },
  device: { drawing: shadow(80, 52) + at(18, 74, PHONE(at(62, 104, `<circle data-s="ring" r="38" fill="none" stroke="${BLUE}" stroke-width="4"/>${FINGERPRINT}${at(30, 30, part("ok", TICK))}`))) + hare(BESIDE), end: { ring: { scale: 1, opacity: 0.35 }, ok: { opacity: 1, scale: 1 } }, pose: PROUD },
  open: { drawing: shadow(74, 50) + at(74, 218, part("lock", LOCK)) + hare(BESIDE) + part("key", KEY), end: { shackle: { y: 0 }, key: { opacity: 0 } }, pose: CALM },
  search: { drawing: hare(MIDDLE) + at(62, 86, part("left", QUESTION(CREAM))) + at(276, 100, part("right", QUESTION(CREAM))) + at(284, 78, part("idea", BUBBLE(BULB))), end: { left: { opacity: 0 }, right: { opacity: 0 }, idea: { opacity: 1, scale: 1 } }, pose: "kind" },
  findKey: { drawing: shadow(76, 54) + part("key", KEY) + at(76, 282, part("pot", POT)) + part("lid", LID) + hare(BESIDE), end: { key: { x: 76, y: 168, turn: 0, opacity: 1 }, lid: { ...LEANING, turn: LEAN } }, pose: PROUD },
  careful: { drawing: shadow(68, 46) + at(18, 140, `<g transform="rotate(-5 50 70)">${part("page", sheet(LINE_COUNT, "line"))}</g>`) + hare(BESIDE) + at(74, 104, part("alert", `<path d="M0-24 27 22H-27Z" fill="${ALERT}" stroke="${ALERT}" stroke-width="8" stroke-linejoin="round"/>${stroke("M0-8V7M0 17v.1", "#fff", 6)}`)), end: { ...written, alert: { scale: 1, opacity: 1 } }, pose: GUARD },
  restore: { drawing: shadow(80, 52) + at(18, 74, PHONE(`${at(24, 128, `<rect width="76" height="13" rx="6.500" fill="${LINE}"/><rect data-s="bar" width="76" height="13" rx="6.500" fill="${BLUE}"/>`)}${at(62, 74, part("kept", `<path d="M-17-22H8L18-12V22H-17Z" fill="#e6f1f8" stroke="${INDIGO}" stroke-width="3" stroke-linejoin="round"/>${stroke("M8-22v10h10M-8-2H9M-8 8H9", INDIGO, 3)}`))}${at(62, 166, part("ok", TICK))}`)) + hare(BESIDE) + file, end: { file: { opacity: 0 }, kept: { opacity: 1, scale: 1 }, bar: { scaleX: 1 }, ok: { opacity: 1, scale: 1 } }, pose: PROUD },
};

export class HareScene extends HareStage {
  private playing = 0;
  private state: SceneState = "calm";

  constructor(host: HTMLElement, private readonly name: SceneName) {
    super(host, SCENES[name].drawing + at(name === "currency" || name === "search" || name === "remember" ? 168 : 212, 120, SPARKS));
    this.finish();
    if (!this.still) {
      this.svg.addEventListener("pointerdown", () => this.replay());
      this.replay();
    }
  }

  react(state: SceneState) {
    if (state === this.state) return;
    this.state = state;
    this.cut();
    if (state === "wrong") this.rig.react("wrong");
    else if (state === "bravo") {
      this.rig.react("bravo");
      if (!this.still) this.sparks();
      if (this.name === "open") this.to("shackle", { y: -16 }, 320, { easing: POP });
    }
  }

  /** Plays the scene from the start, unless something else is being said. */
  replay() {
    if (this.still || this.state === "bravo") return;
    this.cut();
    const turn = this.playing;
    void this.play().then(() => { if (turn === this.playing) this.finish(); }).catch(() => undefined); // Cut short: whoever cut it has set the picture.
  }

  private cut() {
    this.playing += 1;
    this.stopAll();
    this.finish();
  }

  private finish() {
    const { end, pose } = SCENES[this.name];
    for (const [name, look] of Object.entries(end)) this.put(name, look);
    if (typeof pose === "string") this.rig.react(pose); else this.rig.act(pose);
  }

  private async play() { await this[this.name](); }

  /** Carries a part along an arc, and leaves it where it lands. */
  private async carry(name: string, from: Point, to: Point, { duration = 480, height = 46, turn = 0 }: { duration?: number; height?: number; turn?: number } = {}) {
    const middle = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - height };
    this.put(name, { ...to, turn, opacity: 1 });
    await this.parts[name]!.animate([
      { ...css({ ...from, turn: 0, opacity: 1 }), easing: "cubic-bezier(.3,.6,.6,1)" },
      { ...css({ ...middle, turn: turn / 2, opacity: 1 }), easing: "cubic-bezier(.4,0,.8,.5)" },
      css({ ...to, turn, opacity: 1 }),
    ], { duration }).finished;
  }

  private pop(name: string, look: Parameters<typeof css>[0] = {}) {
    this.put(name, { ...look, scale: 0.2, opacity: 0 });
    this.to(name, { ...look, scale: 1, opacity: 1 }, 380, { easing: POP });
  }

  private shake(name: string) {
    this.parts[name]!.animate([0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translate(${x}px, 0)` })), { duration: 420 });
  }

  /** Three currencies juggled, then set down. */
  private async currency() {
    const left = { x: 120, y: 192 }, right = { x: 264, y: 192 };
    const hands = [left, right, left];
    this.rig.act(JUGGLE);
    hands.forEach((hand, i) => this.put(`coin${i}`, { ...hand, turn: 0, opacity: 1 }));
    await this.wait(260);
    for (let toss = 0; toss < 7; toss += 1) {
      const i = toss % 3;
      const from = hands[i]!, to = from === left ? right : left;
      hands[i] = to;
      const flight = this.carry(`coin${i}`, from, to, { duration: 620, height: 165, turn: 360 });
      flight.catch(() => undefined);
      await this.wait(330);
    }
    await this.wait(320);
    this.rig.act(PROUD);
    for (let i = 0; i < 3; i += 1) {
      await this.carry(`coin${i}`, hands[i]!, PILE[i]!, { duration: 300, height: 20 });
    }
    this.rig.jump();
  }

  /** Four lines written down, one after the other. */
  private async write() {
    for (let i = 0; i < LINE_COUNT; i += 1) this.put(`line${i}`, { scaleX: 0 });
    for (let i = 0; i < LINE_COUNT; i += 1) {
      const y = 170 + i * 29;
      this.rig.act({ ...TAP, lhx: 14 + (i % 2) * 4, lhy: 88 + i * 22, py: -1 + i * 1.5 });
      this.to("pencil", { x: 68, y, opacity: 1 }, i === 0 ? 260 : 170);
      await this.wait(i === 0 ? 300 : 190);
      this.to(`line${i}`, { scaleX: 1 }, 470, { easing: "linear" });
      this.to("pencil", { x: 116, y: y - 4 }, 470, { easing: "linear" });
      await this.wait(490);
    }
    this.to("pencil", { x: 112, y: 262 }, 300);
    this.rig.act(PROUD);
    this.rig.jump();
    await this.wait(500);
  }

  /** It looks for the word, and finds it, without ever saying which. */
  private async remember() {
    this.put("known", { opacity: 0 });
    this.put("question", { opacity: 1, turn: 0 });
    this.rig.react("think");
    this.pop("bubble");
    await this.wait(500);
    this.parts["question"]!.animate([0, -14, 12, -8, 0].map((turn) => css({ turn })), { duration: 1500, iterations: 1, easing: EASE });
    await this.wait(1600);
    this.to("question", { opacity: 0 }, 160);
    this.pop("known");
    this.rig.act({ ...PROUD, px: 4, py: -3, hd: 5 });
    this.rig.jump();
    await this.wait(1200);
    this.to("known", { opacity: 0 }, 200);
    this.to("question", { opacity: 1 }, 260);
    await this.wait(260);
  }

  /** The key is shown, then put away in the clay pot, and the lid goes on. */
  private async hideKey() {
    this.put("lid", { ...LEANING, turn: LEAN });
    this.rig.act(HOLD_UP);
    this.pop("key", { x: RAISED.x - 4, y: RAISED.y - 62 });
    await this.wait(900);
    this.rig.act(TAP);
    await this.carry("key", { x: RAISED.x - 4, y: RAISED.y - 62 }, { x: 76, y: 226 }, { duration: 640, height: 50, turn: 360 });
    this.put("key", { x: 76, y: 210, opacity: 0 });
    this.parts["pot"]!.animate([css({ scale: 1 }), css({ scaleX: 1.08, scaleY: 0.93 }), css({ scale: 1 })], { duration: 260 });
    await this.wait(300);
    this.rig.act(WATCH);
    await this.carry("lid", LEANING, { x: 76, y: 219 }, { duration: 520, height: 34 });
    this.rig.act(PROUD);
    this.rig.jump();
    this.sparks();
    await this.wait(900);
  }

  /** One touch on the phone, and it knows. */
  private async device() {
    this.put("ok", { opacity: 0 });
    this.put("ring", { scale: 1, opacity: 0.35 });
    this.rig.act(WATCH);
    await this.wait(600);
    this.rig.act(TAP);
    await this.wait(260);
    for (let beat = 0; beat < 2; beat += 1) {
      this.parts["ring"]!.animate([css({ scale: 0.7, opacity: 1 }), css({ scale: 1.25, opacity: 0 })], { duration: 700, easing: EASE });
      this.parts["print"]!.animate([{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 700 });
      await this.wait(720);
    }
    this.pop("ok");
    this.rig.act(PROUD);
    this.rig.jump();
    this.sparks();
    await this.wait(900);
  }

  /** A welcome, and the key held out: the space waits for the phrase. */
  private async open() {
    this.put("key", { opacity: 0 });
    this.rig.react("hello");
    await this.wait(1900);
    this.rig.act(HOLD_UP);
    this.pop("key", { x: RAISED.x - 4, y: RAISED.y - 62 });
    await this.wait(800);
    this.shake("lock");
    await this.wait(900);
    this.to("key", { x: RAISED.x - 4, y: RAISED.y - 62, scale: 0.4, opacity: 0 }, 260);
    await this.wait(260);
  }

  /** It looks on one side, on the other, then has an idea. */
  private async search() {
    this.put("idea", { opacity: 0 });
    this.put("left", { opacity: 0 });
    this.put("right", { opacity: 0 });
    this.rig.act({ ...PEER, hd: -10, px: -4.5, lean: -3 });
    this.pop("left");
    await this.wait(950);
    this.rig.act({ ...PEER, lx: 58, ly: 176, lhx: 63, lhy: 197, rx: 150, ry: 172, rhx: 144, rhy: 108, hd: 10, px: 4.5, lean: 3 });
    this.pop("right");
    await this.wait(950);
    this.to("left", { opacity: 0 }, 200);
    this.to("right", { opacity: 0 }, 200);
    this.rig.react("think");
    await this.wait(900);
    this.pop("idea");
    this.rig.act({ ...PROUD, px: 4, py: -4, hd: 6 });
    this.rig.jump();
    await this.wait(900);
  }

  /** The lid comes off and the key comes back. */
  private async findKey() {
    this.put("key", { x: 76, y: 226, opacity: 0 });
    this.put("lid", { x: 76, y: 219, turn: 0 });
    this.rig.act(TAP);
    await this.wait(420);
    await this.carry("lid", { x: 76, y: 219 }, LEANING, { duration: 520, height: 34, turn: LEAN });
    this.rig.act(WATCH);
    this.put("key", { x: 76, y: 226, opacity: 1 });
    this.to("key", { x: 76, y: 168 }, 620, { easing: POP });
    await this.wait(420);
    this.rig.act(PROUD);
    this.rig.jump();
    this.sparks();
    await this.wait(900);
  }

  /** It stands beside what would be lost, and makes sure it is seen. */
  private async careful() {
    this.put("alert", { opacity: 0 });
    this.rig.react("warn");
    this.pop("alert");
    await this.wait(700);
    this.shake("page");
    await this.wait(500);
    this.rig.act(GUARD);
    await this.wait(700);
    this.parts["alert"]!.animate([css({ scale: 1 }), css({ scale: 1.14 }), css({ scale: 1 })], { duration: 460 });
    await this.wait(500);
  }

  /** A coin for each place where money sits: the banknotes, the phone, the bank. */
  private async accounts() {
    PLACES.forEach((_, i) => this.put(`ok${i}`, { opacity: 0 }));
    const hand = { x: RAISED.x - 4, y: RAISED.y - 40 };
    this.rig.act(HOLD_UP);
    for (let i = 0; i < PLACES.length; i += 1) {
      this.pop("coin", hand);
      await this.wait(300);
      this.rig.act({ ...TAP, lhy: 104 + i * 34 });
      await this.carry("coin", hand, { x: 104, y: 103 + i * PLACE_GAP }, { duration: 460, height: 40, turn: 360 });
      this.put("coin", { opacity: 0 });
      this.pop(`ok${i}`);
      this.shake(`place${i}`);
      await this.wait(200);
      this.rig.act(HOLD_UP);
    }
    this.rig.act(PROUD);
    this.rig.jump();
    this.sparks();
    await this.wait(900);
  }

  /** It pays for its bread, then writes one line. */
  private async expense() {
    for (let i = 0; i < LINE_COUNT; i += 1) this.put(`line${i}`, { scaleX: 0 });
    const hand = { x: RAISED.x - 4, y: RAISED.y - 40 };
    this.put("pencil", { opacity: 0 });
    this.rig.act(HOLD_UP);
    this.pop("coin", hand);
    await this.wait(700);
    this.rig.act(TAP);
    await this.carry("coin", hand, { x: 78, y: 100 }, { duration: 520, height: 44, turn: 360 });
    this.put("coin", { opacity: 0 });
    this.parts["bread"]!.animate([css({ scale: 1 }), css({ scaleX: 1.12, scaleY: 0.88 }), css({ scale: 1.06, y: -8 }), css({ scale: 1 })], { duration: 460 });
    await this.wait(600);
    this.rig.act({ ...TAP, lhx: 14, lhy: 88 });
    this.to("pencil", { x: 68, y: 170, opacity: 1 }, 260);
    await this.wait(300);
    this.to("line0", { scaleX: 1 }, 700, { easing: "linear" });
    this.to("pencil", { x: 116, y: 166 }, 700, { easing: "linear" });
    await this.wait(740);
    this.to("pencil", { x: 112, y: 262 }, 300);
    this.rig.act(PROUD);
    this.rig.jump();
    await this.wait(700);
  }

  /** Coins go into the jar, and it stops them before the line. */
  private async budget() {
    this.put("level", { scaleY: 0.02 });
    const hand = { x: RAISED.x - 4, y: RAISED.y - 62 };
    this.rig.act(HOLD_UP);
    for (const level of JAR_LEVELS) {
      this.pop("coin", hand);
      await this.wait(260);
      await this.carry("coin", hand, { x: 76, y: 264 - level * 100 }, { duration: 500, height: 50, turn: 360 });
      this.put("coin", { opacity: 0 });
      this.to("level", { scaleY: level }, 260, { easing: POP });
      await this.wait(140);
    }
    this.rig.act(GUARD);
    this.parts["limit"]!.animate([css({ scale: 1 }), css({ scale: 1.16 }), css({ scale: 1 }), css({ scale: 1.16 }), css({ scale: 1 })], { duration: 700 });
    await this.wait(750);
    this.rig.act(PROUD);
    this.rig.jump();
    this.sparks();
    await this.wait(800);
  }

  /** The file goes into the phone, and everything is there again. */
  private async restore() {
    for (const name of ["kept", "ok"]) this.put(name, { opacity: 0 });
    this.put("bar", { scaleX: 0.02 });
    this.rig.act(HOLD_UP);
    this.pop("file", { x: RAISED.x - 6, y: RAISED.y - 34 });
    await this.wait(700);
    this.rig.act(TAP);
    await this.carry("file", { x: RAISED.x - 6, y: RAISED.y - 34 }, { x: 78, y: 150 }, { duration: 560, height: 30 });
    this.put("file", { opacity: 0 });
    this.put("kept", { opacity: 1 });
    this.rig.act(WATCH);
    this.to("bar", { scaleX: 1 }, 1000);
    await this.wait(1000);
    this.pop("ok");
    this.rig.act(PROUD);
    this.rig.jump();
    this.sparks();
    await this.wait(900);
  }
}
