import type { FinancialStateSnapshot } from "../domain/financialState.ts";
import type { LiteracyLocale } from "./corpus.js";

/**
 * The hare's tip of the day on Home. Each one is a sentence of a WiseLearn lesson made shorter, never
 * new advice: `id` is the lesson and `source` the publication the claim comes from (evidence in
 * content/literacy). When the user's own figures call for one, it comes up every other day. The choice is
 * made on the device; nothing is sent.
 */
type TipSignal = "overBudget" | "debt" | "noGoal";
export type LiteracyTip = {
  id: string;
  when?: TipSignal;
  source: keyof typeof TIP_PUBLISHERS;
  text: Record<LiteracyLocale, string>;
  /** The question typed into WiseLearn by "Learn more". */
  ask: Record<LiteracyLocale, string>;
};

export const TIP_PUBLISHERS = {
  "ilo-ci-2023": { fr: "l’Organisation internationale du Travail", en: "the International Labour Organization" },
  "dgjep-2018": { fr: "le ministère de la Jeunesse du Burkina Faso", en: "the Ministry of Youth of Burkina Faso" },
  "jpal-ipa": { fr: "les chercheurs du J-PAL", en: "J-PAL researchers" },
  "asic-moneysmart": { fr: "Moneysmart (Australie)", en: "Moneysmart (Australia)" },
  "fdic-money-smart-adults": { fr: "la FDIC (États-Unis)", en: "the FDIC (United States)" },
  "cfpb-ymyg": { fr: "le CFPB (États-Unis)", en: "the CFPB (United States)" },
  "bclcc": { fr: "la BCLCC (Burkina Faso)", en: "the BCLCC (Burkina Faso)" },
  "lefaso": { fr: "LeFaso.net", en: "LeFaso.net" },
} as const;

export const LITERACY_TIPS: readonly LiteracyTip[] = [
  {
    id: "emergency-fund",
    source: "ilo-ci-2023",
    text: { fr: "Même une petite somme chaque semaine finit par faire une réserve. Gardez-la à part.", en: "Even a small sum every week builds a reserve. Keep it apart." },
    ask: { fr: "Comment constituer un fonds d’urgence avec de petites sommes ?", en: "How do I build an emergency fund with small sums?" },
  },
  {
    id: "pay-yourself-first",
    source: "dgjep-2018",
    text: { fr: "Mettez votre épargne de côté le jour où l’argent arrive, sans attendre la fin du mois.", en: "Put your savings aside the day money arrives, not at the end of the month." },
    ask: { fr: "Pourquoi épargner dès que l’argent arrive ?", en: "Why save as soon as money arrives?" },
  },
  {
    id: "give-savings-a-name",
    when: "noGoal",
    source: "jpal-ipa",
    text: { fr: "Donnez un nom à votre épargne : l’école, une moto. Une étiquette peut aider autant qu’un blocage.", en: "Give your savings a name: school, a motorbike. A label can help as much as a lock." },
    ask: { fr: "Est-ce que donner un but à mon épargne aide vraiment ?", en: "Does giving my savings a purpose really help?" },
  },
  {
    id: "track-your-spending",
    source: "asic-moneysmart",
    text: { fr: "Les petits achats s’additionnent vite. Notez aussi ceux payés en espèces.", en: "Small purchases add up quickly. Write down the cash ones too." },
    ask: { fr: "Comment suivre mes petites dépenses ?", en: "How do I track my small purchases?" },
  },
  {
    id: "stick-to-your-budget",
    when: "overBudget",
    source: "ilo-ci-2023",
    text: { fr: "Un budget déborde ? Dépensez moins sur un autre pour compenser.", en: "One budget is over? Spend less on another to make up for it." },
    ask: { fr: "Comment tenir mon budget quand une dépense déborde ?", en: "How do I keep to my budget when one line goes over?" },
  },
  {
    id: "spending-pressure",
    source: "fdic-money-smart-adults",
    text: { fr: "Envie d’acheter ? Faites une pause. Vous pourrez toujours revenir plus tard.", en: "Want to buy it? Pause. You can always come back later." },
    ask: { fr: "Comment résister à l’envie d’acheter ?", en: "How do I resist the urge to buy?" },
  },
  {
    id: "irregular-income",
    source: "ilo-ci-2023",
    text: { fr: "Un bon mois ? Gardez le surplus pour les mois faibles.", en: "A good month? Keep the extra for the weak ones." },
    ask: { fr: "Comment faire un budget quand mes revenus changent chaque mois ?", en: "How do I budget when my income changes every month?" },
  },
  {
    id: "what-a-loan-really-costs",
    when: "debt",
    source: "ilo-ci-2023",
    text: { fr: "Une petite mensualité sur longtemps peut coûter plus cher. Regardez le total à rembourser.", en: "A small instalment over a long time can cost more. Look at the total to repay." },
    ask: { fr: "Comment calculer ce qu’un prêt coûte vraiment ?", en: "How do I work out what a loan really costs?" },
  },
  {
    id: "how-much-can-you-repay",
    when: "debt",
    source: "ilo-ci-2023",
    text: { fr: "N’empruntez que ce que votre budget vous permet de rembourser chaque mois.", en: "Borrow only what your budget lets you repay each month." },
    ask: { fr: "Combien puis-je rembourser chaque mois ?", en: "How much can I repay each month?" },
  },
  {
    id: "spot-a-scam",
    source: "cfpb-ymyg",
    text: { fr: "De gros gains, vite et sans risque ? C’est un signe d’arnaque.", en: "Big gains, fast and without risk? That is a sign of a scam." },
    ask: { fr: "Comment reconnaître une arnaque ?", en: "How do I spot a scam?" },
  },
  {
    id: "phone-and-mobile-money-fraud",
    source: "bclcc",
    text: { fr: "Ne donnez jamais votre code secret, même à quelqu’un qui dit être votre opérateur.", en: "Never give your secret code, even to someone who says they are your operator." },
    ask: { fr: "Comment protéger mon compte mobile money ?", en: "How do I protect my mobile money account?" },
  },
  {
    id: "answer-requests-for-money",
    source: "lefaso",
    text: { fr: "Prévoyez dans votre budget une somme pour aider les proches. Vous saurez à quoi dire oui.", en: "Plan a sum in your budget for helping relatives. You will know what to say yes to." },
    ask: { fr: "Comment répondre à un proche qui me demande de l’argent ?", en: "How do I answer a relative who asks me for money?" },
  },
];

const FULL_BUDGET = 100;
const HIDDEN_KEY = "wisemoney.tip.hiddenDay";

export function tipById(id: string | undefined): LiteracyTip | undefined {
  return LITERACY_TIPS.find((tip) => tip.id === id);
}

type TipFigures = Pick<FinancialStateSnapshot, "goals" | "debtCredits" | "budgetProgress">;

function signals(figures: TipFigures): Set<TipSignal> {
  const found = new Set<TipSignal>();
  if (Object.values(figures.budgetProgress).some((budget) => budget.percentage > FULL_BUDGET)) found.add("overBudget");
  if (figures.debtCredits.some((item) => item.kind === "debt" && item.status !== "settled")) found.add("debt");
  if (figures.goals.length === 0) found.add("noGoal");
  return found;
}

/** Calendar days since 1970 where the user is, so the tip changes at their midnight. */
function dayNumber(now: Date): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
}

export function tipOfTheDay(figures: TipFigures, now: Date): LiteracyTip {
  const found = signals(figures);
  const called = LITERACY_TIPS.filter((tip) => tip.when != null && found.has(tip.when));
  // Tips tied to a situation wait for it; the others are true for everyone.
  const general = LITERACY_TIPS.filter((tip) => tip.when == null);
  const day = dayNumber(now);
  if (called.length === 0) return general[day % general.length]!;
  const turn = Math.floor(day / 2);
  return day % 2 === 0 ? called[turn % called.length]! : general[turn % general.length]!;
}

export function isTipHidden(now: Date, storage: Pick<Storage, "getItem"> = localStorage): boolean {
  try {
    return storage.getItem(HIDDEN_KEY) === String(dayNumber(now));
  } catch {
    return false;
  }
}

export function hideTipToday(now: Date, storage: Pick<Storage, "setItem"> = localStorage): void {
  try {
    storage.setItem(HIDDEN_KEY, String(dayNumber(now)));
  } catch {
    // Storage unavailable: the tip comes back at the next opening.
  }
}
