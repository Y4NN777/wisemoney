import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import type { LiteracyLocale } from "./corpus.js";

/**
 * Wise's tips on Home. Each one is a sentence of a WiseLearn lesson made shorter, never new advice, with the
 * publication the claim comes from (evidence in content/literacy). The choice is made on the device; nothing
 * is sent.
 */
export type LiteracyTip = {
  /** The lesson it comes from. */
  lesson: string;
  text: string;
  /** Who says it, as written under the tip. */
  publisher: string;
};

type TipFile = {
  publishers: Record<string, string>;
  /** `ask` is the question typed into WiseLearn by "Learn more". */
  lessons: Record<string, { ask: string; tips: { source: string; text: string }[] }>;
};

/** Both files hold the same tips in the same order, so a position means the same tip in either language. */
async function readTipFile(locale: LiteracyLocale): Promise<TipFile> {
  return locale === "fr" ? (await import("./tips.fr.json")).default : (await import("./tips.en.json")).default;
}

export async function loadTips(locale: LiteracyLocale): Promise<LiteracyTip[]> {
  const { lessons, publishers } = await readTipFile(locale);
  return Object.entries(lessons).flatMap(([lesson, { tips }]) =>
    tips.map(({ source, text }) => ({ lesson, text, publisher: publishers[source] ?? source })));
}

export async function loadTipQuestion(lesson: string, locale: LiteracyLocale): Promise<string> {
  return (await readTipFile(locale)).lessons[lesson]?.ask ?? "";
}

type TipSignal = "overBudget" | "debt" | "noGoal";
const LESSONS_FOR: Record<TipSignal, readonly string[]> = {
  overBudget: ["stick-to-your-budget", "spending-pressure", "essential-and-non-essential"],
  debt: ["how-much-can-you-repay", "when-debt-becomes-too-much", "what-a-loan-really-costs"],
  noGoal: ["set-goals", "cost-your-goals", "savings-plan", "give-savings-a-name"],
};

const FULL_BUDGET = 100;
type TipFigures = Pick<FinancialStateSnapshot, "goals" | "debtCredits" | "budgetProgress">;

/** The most pressing situation the figures show, if any. */
function signalOf(figures: TipFigures): TipSignal | null {
  if (Object.values(figures.budgetProgress).some((budget) => budget.percentage > FULL_BUDGET)) return "overBudget";
  if (figures.debtCredits.some((item) => item.kind === "debt" && item.status !== "settled")) return "debt";
  return figures.goals.length === 0 ? "noGoal" : null;
}

/** Calendar days since 1970 where the user is, so the day changes at their midnight. */
function dayNumber(now: Date): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
}

type TipStorage = Pick<Storage, "getItem" | "setItem">;
const HIDDEN_KEY = "wisemoney.tip.hiddenDay";
const TURN_KEY = "wisemoney.tip.turn";
const OPENED_KEY = "wisemoney.tip.openedDay";

function readNumber(storage: Pick<Storage, "getItem">, key: string): number | null {
  try {
    const value = Number.parseInt(storage.getItem(key) ?? "", 10);
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

function writeNumber(storage: Pick<Storage, "setItem">, key: string, value: number): void {
  try {
    storage.setItem(key, String(value));
  } catch {
    // Storage unavailable: the tips start again at the next opening.
  }
}

/** Far enough apart that two tips in a row come from different subjects; shares no divisor with the number of tips, so all of them come up before one returns. */
const STEP = 40;

/** Position of the next tip: every tip is shown once before any comes back. */
export function nextTip(tips: readonly LiteracyTip[], storage: TipStorage = localStorage): number {
  const turn = readNumber(storage, TURN_KEY) ?? 0;
  writeNumber(storage, TURN_KEY, (turn + 1) % tips.length);
  return (turn * STEP) % tips.length;
}

/** Position of the tip shown when the space opens: the first of the day speaks to the user's situation, the others follow their turn. */
export function openingTip(tips: readonly LiteracyTip[], figures: TipFigures, now: Date, storage: TipStorage = localStorage): number {
  const signal = signalOf(figures);
  const day = dayNumber(now);
  if (signal == null || readNumber(storage, OPENED_KEY) === day) return nextTip(tips, storage);
  writeNumber(storage, OPENED_KEY, day);
  const fitting = tips.flatMap((tip, position) => (LESSONS_FOR[signal].includes(tip.lesson) ? [position] : []));
  return fitting[day % fitting.length] ?? nextTip(tips, storage);
}

export function isTipHidden(now: Date, storage: Pick<Storage, "getItem"> = localStorage): boolean {
  return readNumber(storage, HIDDEN_KEY) === dayNumber(now);
}

export function hideTipToday(now: Date, storage: Pick<Storage, "setItem"> = localStorage): void {
  writeNumber(storage, HIDDEN_KEY, dayNumber(now));
}
