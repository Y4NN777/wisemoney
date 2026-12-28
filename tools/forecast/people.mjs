/** Invented people who write events in the app's own shape. They compare choices; they prove nothing about real people. */
import { gauss, rng } from "./net.mjs";
import { DAY } from "./route.mjs";
export const START = Date.UTC(2026, 0, 5);
export const CATEGORIES = ["food", "transport", "airtime", "market", "leisure", "health", "gifts", "other"];

/** habit 0: everything at random. noted: share of the movements this person writes down. */
export function person(seed, { habit = 1, noted = 1, weeks = 26 } = {}) {
  const r = rng(seed * 7919 + 13), between = (a, b) => a + (b - a) * r(), size = between(0.6, 1.8);
  const plan = CATEGORIES.map((id) => ({ id,
    chance: { food: between(0.5, 1), transport: between(0.4, 1), airtime: 0, market: between(0.4, 1), leisure: between(0.1, 0.6), health: 0.03, gifts: 0.05, other: 0.15 }[id],
    hour: { food: between(11, 14), transport: between(6, 9), airtime: between(9, 20), market: between(7, 11), leisure: between(17, 22), health: 11, gifts: 15, other: between(9, 20) }[id],
    amount: size * { food: 900, transport: 1000, airtime: 900, market: 5500, leisure: 2500, health: 5000, gifts: 4000, other: 2000 }[id],
    spread: between(0.15, 0.5) }));
  const every = between(3, 10), marketDay = Math.floor(between(0, 7)), offWork = r() < 0.7, boost = between(0.2, 1), incomeDays = between(0.15, 0.6), incomeSize = size * between(7000, 15000);
  const truth = [], events = []; let sinceAirtime = Math.floor(between(0, every)), id = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const date = new Date(START + i * DAY), weekday = (date.getUTCDay() + 6) % 7, sincePay = (date.getUTCDate() + 31 - 28) % 31, lift = 1 + boost * habit * Math.exp(-sincePay / 5), list = [];
    sinceAirtime++;
    for (const c of plan) {
      let chance = c.chance, hour = c.hour + gauss(r) * 1.2;
      if (c.id === "transport" && offWork) chance = weekday > 4 ? 0.1 : c.chance;
      if (c.id === "market") chance = weekday === marketDay ? c.chance : 0.03;
      if (c.id === "leisure") chance = weekday > 3 ? c.chance : c.chance * 0.2;
      if (c.id === "airtime") chance = 1 / (1 + Math.exp(-(sinceAirtime - every) * 1.6));
      if (habit === 0) { chance = { food: 0.7, transport: 0.6, airtime: 0.16, market: 0.15, leisure: 0.2 }[c.id] ?? c.chance; hour = between(6, 22); }
      if (r() >= Math.min(0.97, chance * (c.id === "airtime" ? 1 : Math.sqrt(lift)))) continue;
      if (c.id === "airtime") sinceAirtime = 0;
      list.push({ category: c.id, hour: Math.max(5, Math.min(22, hour)), amount: Math.max(50, Math.round(c.amount * Math.sqrt(lift) * Math.exp(c.spread * gauss(r)) / 25) * 25) });
    }
    list.sort((a, b) => a.hour - b.hour); const income = r() < incomeDays * (weekday === 6 && habit ? 0.3 : 1) ? Math.round(incomeSize * Math.exp(0.6 * gauss(r)) / 100) * 100 : 0; truth.push({ list, income });
    let wrote = false; const write = (hour, category, amount, direction) => { if (r() >= noted) return; wrote = true; const at = START + i * DAY + Math.floor(hour * 36e5); events.push({ id: "e" + seed + "-" + id++, timestamp: at, type: "transaction_created", payload: { accountId: "a", categoryId: category, amount: { minorUnits: amount, currency: "XOF" }, direction, tags: [] } }); };
    for (const m of list) write(m.hour, m.category, m.amount, "expense"); if (income) write(18, "income", income, "income");
    if (!wrote && list.length === 0 && income === 0 && r() < noted) events.push({ id: "e" + seed + "-" + id++, timestamp: START + i * DAY + 21 * 36e5, type: "day_confirmed_empty", payload: { day: START + i * DAY } });
  }
  return { events, truth };
}
