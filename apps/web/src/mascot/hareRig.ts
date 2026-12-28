import { HARE_ART, HARE_DEFS } from "./hareArt.ts";

/**
 * The hare's movement: a pose is a set of numbers and springs carry the drawing from one to the
 * next, so every reaction blends with the last. It breathes, blinks and looks at the finger. With
 * reduced motion it takes the pose and stays still.
 */
export type HareMood = "rest" | "hello" | "ask" | "think" | "warn" | "kind" | "bravo" | "tell" | "wrong";
export type HareOutfit = "" | "learn" | "help";

export type HarePose = {
  lx: number; ly: number; lhx: number; lhy: number; rx: number; ry: number; rhx: number; rhy: number;
  el: number; er: number; hd: number; px: number; py: number; wide: number; happy: number;
  bl: number; br: number; bt: number; mw: number; mc: number; mo: number; lean: number;
};
type PoseName = Exclude<HareMood, "tell" | "wrong">;

const REST: HarePose = { lx: 58, ly: 176, lhx: 63, lhy: 197, rx: 142, ry: 176, rhx: 137, rhy: 197, el: -27, er: 27, hd: 0, px: 0, py: 0, wide: 1, happy: 0, bl: 0, br: 0, bt: 0, mw: 11, mc: 4, mo: 0, lean: 0 };
const POSES: Record<PoseName, Partial<HarePose>> = {
  rest: {},
  hello: { mo: 0.55, mw: 13, mc: 5, hd: 3, bl: -2, br: -2 },
  ask: { rx: 152, ry: 168, rhx: 170, rhy: 152, hd: 5, mo: 0.2, px: 2, lean: 2, bl: -1, br: -1 },
  think: { rx: 154, ry: 178, rhx: 115, rhy: 140, lx: 62, ly: 190, lhx: 112, lhy: 182, hd: -6, px: 3.5, py: -4, er: 44, el: -22, bl: 2, br: -5, bt: 4, mw: 7, mc: -1.5, lean: -2 },
  warn: { lx: 46, ly: 170, lhx: 42, lhy: 140, rx: 154, ry: 170, rhx: 158, rhy: 140, el: -13, er: 13, wide: 1.16, bl: -5, br: -5, mw: 6, mc: 0, mo: 0.62 },
  kind: { rx: 150, ry: 174, rhx: 160, rhy: 166, lx: 62, lhx: 86, lhy: 170, hd: -7, mo: 0.1, bl: -3, br: -1, bt: -3, el: -34, er: 32 },
  bravo: { lx: 46, ly: 158, lhx: 38, lhy: 112, rx: 154, ry: 158, rhx: 162, rhy: 112, happy: 1, mw: 15, mc: 6, mo: 0.9, el: -34, er: 34, bl: -3, br: -3 },
};
/** Held still, the greeting keeps its hand up instead of waving. */
const STILL_HELLO: Partial<HarePose> = { rx: 152, ry: 164, rhx: 164, rhy: 120 };
const KEYS = Object.keys(REST) as (keyof HarePose)[];
/** Stiffness and damping: ears trail, eyes and mouth are quick, the body is in between. */
const SPRING: Partial<Record<keyof HarePose, readonly [number, number]>> = { el: [130, 9], er: [130, 9], px: [420, 34], py: [420, 34], happy: [380, 34], mo: [380, 34] };
const BODY_SPRING = [190, 17] as const;

/** Sleeve and its edge: the woven tunic, the green jacket of WiseLearn, the white coat of WiseHelp. */
const SLEEVES: Record<HareOutfit, readonly [string, string]> = { "": ["url(#lv-dan)", "#0a2740"], learn: ["#1f5a4c", "#0f2f27"], help: ["#f7fafc", "#b9cad6"] };

const GRAVITY = 1150;
const FLOOR_Y = 235;
const GAZE_MEMORY_MS = 2500;
const MAX_FRAME_S = 0.05;
const SUBSTEPS = 4;
const ASK_THEN_THINK_MS = 1900;
const STARTLE_THEN_KIND_MS = 1100;
const POKE_MS = 850;
const JUMP_SPEED = 175;
/** A calm hare settles this long after its last gesture, then only blinks now and then. */
const SETTLE_MS = 3000;
const NAP_MS = 4500;
const BLINK_MS = 400;

const { sin, max, min, hypot, abs, random } = Math;
const n = (value: number) => value.toFixed(2);

let pointer: { x: number; y: number; at: number } | null = null;
const active = new Set<HareRig>();
let frame = 0;
let lastFrame = 0;

function tick(now: number) {
  frame = 0;
  const dt = min(MAX_FRAME_S, (now - lastFrame) / 1000);
  lastFrame = now;
  let moving = false;
  for (const hare of active) {
    if (!hare.visible || hare.paused || hare.settled(now)) continue;
    moving = true;
    for (let i = 0; i < SUBSTEPS; i += 1) hare.step(dt / SUBSTEPS);
    hare.draw();
  }
  if (moving && !document.hidden) frame = requestAnimationFrame(tick);
}
function wake() {
  if (frame !== 0 || active.size === 0) return;
  lastFrame = performance.now();
  frame = requestAnimationFrame(tick);
}
const onPointer = (event: PointerEvent) => { pointer = { x: event.clientX, y: event.clientY, at: performance.now() }; };
function listen(on: boolean) {
  const change = on ? "addEventListener" : "removeEventListener";
  document[change]("visibilitychange", wake);
  window[change]("pointermove", onPointer as EventListener, { passive: true });
  window[change]("pointerdown", onPointer as EventListener, { passive: true });
}

/** An arm bent at the elbow: the forearm path, the sleeve path and the angle of the hand. */
function arm(sx: number, sy: number, cx: number, cy: number, hx: number, hy: number): [string, string, number] {
  const ax = (sx + cx) / 2, ay = (sy + cy) / 2, bx = (cx + hx) / 2, by = (cy + hy) / 2, mx = (ax + bx) / 2, my = (ay + by) / 2;
  return [`M${mx} ${my}Q${bx} ${by} ${hx} ${hy}`, `M${sx} ${sy}Q${ax} ${ay} ${mx} ${my}`, Math.atan2(hy - cy, hx - cx) * (180 / Math.PI) + 90];
}

export class HareRig {
  readonly element: SVGSVGElement;
  visible = true;
  /** Holds the drawing where it is, until resumed. */
  paused = false;
  private awakeUntil = Infinity;
  private nap = 0;
  private readonly drawn = new Map<string, string>();
  private readonly parts: Record<string, SVGElement> = {};
  private readonly still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly observer: IntersectionObserver;
  private readonly timers = new Set<number>();
  private mood: PoseName = "rest";
  private base: Partial<HarePose> = {};
  private pose: HarePose = { ...REST };
  private target: HarePose = { ...REST };
  private readonly speed = Object.fromEntries(KEYS.map((key) => [key, 0])) as HarePose;
  private height = 0;
  private fall = 0;
  private squash = 0;
  private squashSpeed = 0;
  private clock = random() * 9;
  private moodClock = 0;
  private nextHop = 1 + random() * 2;
  private blink = 1 + random() * 3;
  private lookIn = 2;
  private gaze = { x: 0, y: 0 };
  private talking = 0;
  private hops = 0;
  private box: DOMRect | null = null;
  private boxAt = 0;

  /** `calm`: a small head beside the content. Drawing it without end would keep a phone busy while nothing happens. */
  constructor(host: Element, private readonly calm = false) {
    if (document.getElementById("lv-fur") == null) document.body.insertAdjacentHTML("afterbegin", HARE_DEFS);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 -8 200 252");
    svg.innerHTML = HARE_ART;
    svg.querySelectorAll<SVGElement>("[data-p]").forEach((part) => { this.parts[part.dataset["p"]!] = part; });
    this.element = svg;
    this.wear("");
    svg.addEventListener("pointerdown", this.poke);
    this.observer = new IntersectionObserver((entries) => { this.visible = entries[entries.length - 1]!.isIntersecting; wake(); });
    this.observer.observe(svg);
    host.append(svg);
    if (!this.still) {
      if (active.size === 0) listen(true);
      active.add(this);
      this.stayAwake(SETTLE_MS);
    }
    this.draw();
  }

  dispose() {
    this.observer.disconnect();
    this.clearTimers();
    window.clearTimeout(this.nap);
    if (active.delete(this) && active.size === 0) {
      listen(false);
      cancelAnimationFrame(frame);
      frame = 0;
    }
    this.element.remove();
  }

  wear(outfit: HareOutfit) {
    this.element.querySelectorAll<SVGElement>("[data-w]").forEach((part) => { part.style.display = part.dataset["w"] === outfit ? "" : "none"; });
    const [cloth, edge] = SLEEVES[outfit];
    for (const side of ["L", "R"]) {
      this.set(`${side}d`, "stroke", cloth);
      this.set(`${side}c`, "stroke", edge);
    }
  }

  private stayAwake(ms: number) {
    if (this.calm) this.awakeUntil = performance.now() + ms;
    window.clearTimeout(this.nap);
    this.nap = 0;
    wake();
  }

  /** True once a calm hare has nothing left to finish; the first time, it plans its next blink. */
  settled(now: number): boolean {
    if (now < this.awakeUntil || this.blink < 0 || this.height > 0 || this.talking > 0) return false;
    if (this.nap === 0) this.nap = window.setTimeout(() => { this.blink = 0.05; this.stayAwake(BLINK_MS); }, NAP_MS + random() * NAP_MS);
    return true;
  }

  react(mood: HareMood) {
    this.stayAwake(SETTLE_MS);
    this.clearTimers();
    this.talking = 0;
    if (mood === "ask") {
      this.take(this.still ? "think" : "ask");
      if (!this.still) { this.talking = 1.5; this.later(ASK_THEN_THINK_MS, () => this.take("think")); }
    } else if (mood === "tell") {
      this.take("kind");
      this.talking = 2.2;
    } else if (mood === "wrong") {
      this.take("warn");
      if (!this.still) this.later(STARTLE_THEN_KIND_MS, () => { this.take("kind"); this.talking = 1.4; });
    } else {
      this.take(mood);
    }
  }

  /** A gesture of its own, for a scene: the pose is held until the next one, talking for a while if asked. */
  act(pose: Partial<HarePose>, talkingFor = 0) {
    this.clearTimers();
    this.mood = "rest";
    this.base = pose;
    this.target = { ...REST, ...pose };
    this.talking = talkingFor;
    if (this.still) { this.pose = { ...this.target }; this.draw(); }
  }

  jump() { if (!this.still) this.hop(JUMP_SPEED); }

  resume() { this.paused = false; wake(); }

  private take(mood: PoseName) {
    this.mood = mood;
    this.base = POSES[mood];
    this.moodClock = 0;
    this.nextHop = 3 + random() * 2;
    this.target = { ...REST, ...POSES[mood] };
    if (this.still) {
      this.pose = { ...this.target, ...(mood === "hello" ? STILL_HELLO : {}) };
      this.draw();
    } else if (mood === "bravo") {
      this.hops = 3;
      this.hop(215);
    } else if (mood === "warn") {
      this.hop(130);
      this.speed.hd -= 60;
      this.speed.el += 300;
      this.speed.er -= 300;
    } else {
      this.speed.hd += (random() - 0.5) * 50;
    }
  }

  private readonly poke = () => {
    if (this.still) return;
    this.stayAwake(SETTLE_MS);
    const back = this.base;
    this.hops = 1;
    this.hop(190);
    this.speed.el -= 420;
    this.speed.er += 420;
    this.target = { ...this.target, happy: 1, mo: 0.8, mw: 14, mc: 6 };
    this.later(POKE_MS, () => { if (this.base === back) this.target = { ...REST, ...back }; });
  };

  private hop(speed: number) {
    if (this.height > 0) return;
    this.fall = speed;
    this.squashSpeed -= 1.2;
  }

  private later(ms: number, run: () => void) {
    const id = window.setTimeout(() => { this.timers.delete(id); run(); }, ms);
    this.timers.add(id);
  }

  private clearTimers() {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
  }

  /** Where the eyes go: the finger for a moment after it moved, otherwise small wandering looks. */
  private lookAt(goal: HarePose) {
    let { x, y } = this.gaze;
    if (pointer != null && pointer.at > performance.now() - GAZE_MEMORY_MS) {
      if (this.box == null || this.clock - this.boxAt > 0.3) { this.box = this.element.getBoundingClientRect(); this.boxAt = this.clock; }
      const dx = pointer.x - this.box.left - this.box.width / 2;
      const dy = pointer.y - this.box.top - this.box.height * 0.4;
      const distance = max(1, hypot(dx, dy));
      const pull = min(1, distance / 90);
      x = (dx / distance) * 4.5 * pull;
      y = (dy / distance) * 4 * pull;
      goal.hd += (dx / distance) * 4 * pull;
      goal.px = 0;
      goal.py = 0;
    }
    goal.px = max(-4.5, min(4.5, goal.px + x));
    goal.py = max(-4, min(4, goal.py + y));
  }

  step(dt: number) {
    this.clock += dt;
    this.moodClock += dt;
    this.blink -= dt;
    this.lookIn -= dt;
    this.talking = max(0, this.talking - dt);
    const t = this.clock, mt = this.moodClock, mood = this.mood;
    if (this.blink < -0.14) this.blink = random() < 0.2 ? 0.12 : 2 + random() * 3;
    if (this.lookIn < 0) {
      this.lookIn = 1.2 + random() * 2.5;
      this.gaze = { x: random() < 0.5 ? 0 : (random() - 0.5) * 7, y: random() < 0.6 ? 0 : (random() - 0.5) * 4 };
      if (random() < 0.45) this.speed[random() < 0.5 ? "el" : "er"] += random() < 0.5 ? -260 : 260;
    }
    if (mt > this.nextHop) {
      this.nextHop = mt + 4 + random() * 3;
      if (mood === "bravo") { this.hops = 1; this.hop(185); }
    }
    const goal = { ...this.target };
    if (mood === "hello" && mt % 6.5 < 2.7) { goal.rx = 152; goal.ry = 164; goal.rhx = 162 + sin(mt * 13) * 9; goal.rhy = 120 + abs(sin(mt * 13)) * 3; goal.hd = 6; }
    if (mood === "think") { goal.rhy += sin(t * 5) * 1.2; goal.hd += sin(t * 0.9) * 2; }
    if (mood === "bravo") { goal.lhx += sin(t * 9) * 4; goal.rhx -= sin(t * 9) * 4; goal.hd = sin(t * 4.5) * 4; }
    if (mood === "ask" || mood === "kind") goal.rhy += sin(t * 6) * (this.talking > 0 ? 5 : 1);
    goal.hd += sin(t * 0.8) * 1.2;
    goal.lean += sin(t * 0.6);
    goal.lhy += sin(t * 2);
    if (this.talking > 0) goal.mo = 0.15 + abs(sin(t * 11) * sin(t * 4.3)) * 0.7;
    this.lookAt(goal);
    goal.el += this.fall * 0.05;
    goal.er -= this.fall * 0.05;
    for (const key of KEYS) {
      const [stiffness, damping] = SPRING[key] ?? BODY_SPRING;
      this.speed[key] += ((goal[key] - this.pose[key]) * stiffness - this.speed[key] * damping) * dt;
      this.pose[key] += this.speed[key] * dt;
    }
    this.fall -= GRAVITY * dt;
    this.height += this.fall * dt;
    if (this.height <= 0) {
      if (this.fall < -60) {
        this.squashSpeed -= min(2.6, -this.fall * 0.011);
        this.hops -= 1;
        if (this.hops > 0) this.later(90, () => this.hop(170));
      }
      this.height = 0;
      this.fall = max(0, this.fall);
    }
    this.squashSpeed += (-this.squash * 260 - this.squashSpeed * 15) * dt;
    this.squash += this.squashSpeed * dt;
  }

  /** Written only when it changed: the browser paints again for every write. */
  private set(part: string, name: string, value: string) {
    const key = `${part}.${name}`;
    if (this.drawn.get(key) === value) return;
    this.drawn.set(key, value);
    this.parts[part]!.setAttribute(name, value);
  }
  private move(part: string, transform: string) { this.set(part, "transform", transform); }

  draw() {
    const p = this.pose, t = this.clock;
    const breath = this.still ? 0 : sin(t * 2.2) * 0.009;
    const tall = 1 + max(-0.22, min(0.18, this.squash)) + breath + min(0.05, abs(this.fall) * 0.0002);
    this.move("all", `translate(100 ${n(FLOOR_Y - this.height)}) scale(${n(1 / tall)} ${n(tall)}) translate(-100 -${FLOOR_Y})`);
    const near = max(0.6, 1 - this.height / 90);
    this.set("sh", "rx", n(46 * near));
    this.set("sh", "opacity", n(0.2 * near));
    this.move("up", `rotate(${n(p.lean)} 100 210)`);
    this.move("hd", `rotate(${n(p.hd)} 100 138)`);
    this.move("hat", `translate(0 ${n(-max(-1, min(7, -this.fall * 0.022)))})`);
    this.move("fr", this.mood === "think" && !this.still ? `rotate(${n(-max(0, sin(t * 7)) * 9)} 103 235)` : "");
    this.move("el", `translate(72 76) rotate(${n(p.el)})`);
    this.move("er", `translate(128 76) rotate(${n(p.er)})`);
    const lid = !this.still && this.blink < 0 ? 0.06 : 1;
    const opening = max(0.02, lid * (1 - max(0, min(1, p.happy)))) * p.wide;
    this.move("e1", `translate(80 97) scale(${n(p.wide)} ${n(opening)})`);
    this.move("e2", `translate(120 97) scale(${n(p.wide)} ${n(opening)})`);
    this.move("e1p", `translate(${n(p.px)} ${n(p.py)})`);
    this.move("e2p", `translate(${n(p.px)} ${n(p.py)})`);
    const smiling = p.happy > 0.5;
    this.set("hp", "opacity", smiling ? "1" : "0");
    this.set("e1", "opacity", smiling ? "0" : "1");
    this.set("e2", "opacity", smiling ? "0" : "1");
    this.move("b1", `translate(79 ${n(82 + p.bl)}) rotate(${n(-p.bt)})`);
    this.move("b2", `translate(121 ${n(82 + p.br)}) rotate(${n(-p.bt)})`);
    this.move("no", `translate(0 ${n(this.still ? 0 : max(0, sin(t * 9) * sin(t * 0.9)) * -1.2)})`);
    const w = p.mw, c = p.mc, gape = max(0, p.mo), open = gape > 0.12;
    const lip = 121 - c * 0.3, upper = lip + c * 1.1, lower = upper + gape * 23 + 0.1;
    this.set("mo", "d", `M${n(100 - w)} ${n(lip)}Q100 ${n(upper + (open ? 0 : c * 0.7))} ${n(100 + w)} ${n(lip)}${open ? `Q100 ${n(lower + c)} ${n(100 - w)} ${n(lip)}z` : ""}`);
    this.set("mo", "fill", open ? "#6a231e" : "none");
    this.move("tt", `translate(0 ${n(lip + c * 0.5)}) scale(1 ${n(min(1, gape * 1.5))})`);
    this.set("tt", "opacity", gape > 0.3 && w > 8 ? "1" : "0");
    this.limb("L", 77, p.lx, p.ly, p.lhx, p.lhy);
    this.limb("R", 123, p.rx, p.ry, p.rhx, p.rhy);
  }

  private limb(side: "L" | "R", shoulder: number, cx: number, cy: number, hx: number, hy: number) {
    const [forearm, sleeve, angle] = arm(shoulder, 149, cx, cy, hx, hy);
    this.set(`${side}a`, "d", forearm);
    this.set(`${side}b`, "d", forearm);
    this.set(`${side}c`, "d", sleeve);
    this.set(`${side}d`, "d", sleeve);
    this.move(`${side}h`, `translate(${n(hx)} ${n(hy)}) rotate(${n(angle)})`);
  }
}
