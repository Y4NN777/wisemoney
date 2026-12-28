/** The seven talents: what each one reads, what it answers, and the simple calculation it must beat. */
import { newNet, predict, rng, startFrom, train } from "./net.mjs";
import { CATEGORIES } from "./people.mjs";
const K = CATEGORIES.length, index = new Map(CATEGORIES.map((c, i) => [c, i]));
const weekdayOf = (i) => i % 7, hot = (x, at) => { x[at] = 1; };
/** Day of the month matters through the pay: here it falls on the 28th. */
const dateOf = (i) => new Date(Date.UTC(2026, 0, 5) + i * 864e5).getUTCDate();
const sincePay = (i) => (dateOf(i) + 3) % 31;
const log = (p) => Math.log(Math.max(1e-6, p)), chanceLoss = (y, p) => -(y ? log(p) : log(1 - p)), levelLoss = (y, m) => 2 * ((y > 0 ? y * Math.log(y / m) : 0) - y + m);
const mean = (a) => a.reduce((t, v) => t + v, 0) / Math.max(1, a.length);
const known = (d) => d.status !== "unknown";

export function features(t) {
  const lastSeen = Array.from({ length: K }, () => []);
  t.purchases.forEach((p) => { const l = lastSeen[index.get(p.category)]; if (l.at(-1) !== p.day) l.push(p.day); });
  return { ...t, lastSeen };
}
/** 1. Next purchase: which category, knowing the moment and the one before. */
const momentX = (day, hour, before) => { const x = new Float64Array(7 + 6 + K + 2); hot(x, weekdayOf(day)); for (let b = 0; b < 6; b++) x[7 + b] = Math.exp(-(((hour - (7 + b * 3)) / 2) ** 2)); if (before != null) hot(x, 13 + before); x[13 + K] = Math.exp(-sincePay(day) / 5); x[14 + K] = weekdayOf(day) > 4 ? 1 : 0; return x; };
const nextRows = (t, a, b) => t.purchases.map((p, i) => ({ p, before: t.purchases[i - 1]?.day === p.day ? index.get(t.purchases[i - 1].category) : null })).filter(({ p }) => p.hour != null && p.day >= a && p.day < b).map(({ p, before }) => ({ x: momentX(p.day, p.hour, before), y: index.get(p.category), slot: Math.min(3, Math.floor((p.hour - 5) / 5)) }));
function slotTable(rows) { const all = new Float64Array(K).fill(0.3), by = Array.from({ length: 4 }, () => new Float64Array(K)); rows.forEach((r) => { all[r.y]++; by[r.slot][r.y]++; }); const n = all.reduce((a, b) => a + b, 0); return (slot) => { const m = by[slot].reduce((a, b) => a + b, 0); return CATEGORIES.map((_, k) => (by[slot][k] + 4 * all[k] / n) / (m + 4)); }; }

/** 2. What comes back: will this category be bought on this day, knowing how long ago it last was. */
function rhythm(t, k, day) { const l = t.lastSeen[k].filter((d) => d < day), gaps = l.slice(-9).map((d, i, a) => (i ? d - a[i - 1] : 0)).slice(1); return { last: l.at(-1), gap: gaps.length > 1 ? mean(gaps) : null }; }
const backX = (k, day, since, gap, rate) => { const x = new Float64Array(7 + K + 6); hot(x, weekdayOf(day)); hot(x, 7 + k); const q = gap ? Math.min(3, since / gap) : 1; x[7 + K] = q - 1; x[8 + K] = q > 0.9 ? 1 : 0; x[9 + K] = Math.min(1, 1 / (gap ?? 10)); x[10 + K] = Math.log(rate / (1 - rate)) / 3; x[11 + K] = Math.exp(-sincePay(day) / 5); x[12 + K] = since === 1 ? 1 : 0; return x; };
/** Share of the last 56 known days with a purchase; by weekday too, pulled towards the overall share. */
function rates(t, k, end) { let n = 0, y = 0; const by = Array.from({ length: 7 }, () => [0, 0]); for (let i = Math.max(0, end - 56); i < end; i++) if (known(t.days[i])) { const b = t.days[i].by[CATEGORIES[k]] ? 1 : 0; n++; y += b; by[weekdayOf(i)][0]++; by[weekdayOf(i)][1] += b; } const all = (y + 0.5) / (n + 2); return { all, on: (d) => (by[d][1] + 4 * all) / (by[d][0] + 4) }; }
function backRows(t, a, b, rateAt) { const rows = []; for (let i = a; i < b; i++) if (known(t.days[i])) for (let k = 0; k < K; k++) { const { last, gap } = rhythm(t, k, i); if (last == null) continue; const s = rateAt(k, i); rows.push({ x: backX(k, i, i - last, gap, s.all), y: t.days[i].by[CATEGORIES[k]] ? 1 : 0, simple: s.on(weekdayOf(i)), k }); } return rows; }

/** 3. Everyday spending of a day, as a multiple of the usual day. */
const usual = (t, end) => { const a = []; for (let i = Math.max(0, end - 28); i < end; i++) if (known(t.days[i])) a.push(t.days[i].spent); return mean(a); };
const dayX = (day) => { const x = new Float64Array(10); hot(x, weekdayOf(day)); const s = sincePay(day); x[7] = Math.exp(-s / 2.5); x[8] = Math.exp(-s / 8); x[9] = s / 30 - 0.5; return x; };
const dayRows = (t, a, b, u) => { const rows = []; for (let i = Math.max(a, 7); i < b; i++) { const s = u ?? usual(t, i); if (known(t.days[i]) && s > 0) rows.push({ x: dayX(i), y: Math.min(4, t.days[i].spent / s) }); } return rows; };

/** 6. A forgotten day: would this person normally have written something? */
const wroteRows = (t, a, b) => { const rows = []; for (let i = Math.max(a, 1); i < b; i++) if (known(t.days[i])) { const x = new Float64Array(10); hot(x, weekdayOf(i)); x[7] = Math.exp(-sincePay(i) / 5); x[8] = t.days[i - 1].status === "noted" ? 1 : 0; x[9] = t.days[i - 1].status === "nothing" ? 1 : 0; rows.push({ x, y: t.days[i].status === "noted" ? 1 : 0 }); } return rows; };

/** 7. Income of the coming week, as a multiple of the usual week. */
const weekIncome = (t, w) => { let s = 0, n = 0; for (let i = w * 7; i < w * 7 + 7; i++) if (known(t.days[i])) { s += t.days[i].income; n++; } return n > 0 ? s * 7 / n : null; };
const incomeRows = (t, a, b) => { const rows = [], all = []; for (let w = 0; w < b; w++) { const y = weekIncome(t, w), past = all.slice(-8).filter((v) => v != null), u = mean(past); if (w >= Math.max(a, 3) && y != null && u > 0) { const x = new Float64Array(4); x[0] = Math.min(3, (all.at(-1) ?? u) / u) - 1; x[1] = Math.min(3, mean(past.slice(-3)) / u) - 1; x[2] = Math.exp(-sincePay(w * 7 + 6) / 7); x[3] = sincePay(w * 7) / 30 - 0.5; rows.push({ x, y: Math.min(4, y / u), past: past.map((v) => v / u) }); } all.push(y); } return rows; };

/** 4 and 5 use talent 2: play the coming days many times, category by category. */
function play(t, k, from, to, net, simple, r, runs = 60) {
  const amounts = t.purchases.filter((p) => p.category === CATEGORIES[k]).slice(-30).map((p) => p.amount), { last, gap } = rhythm(t, k, from); if (amounts.length < 4 || last == null) return null;
  const totals = []; for (let n = 0; n < runs; n++) { let since = from - last, sum = 0; for (let i = from; i < to; i++, since++) { const p = net ? predict(net, backX(k, i, since, gap, simple.all))[0] : simple.on(weekdayOf(i)); if (r() < p) { sum += amounts[Math.floor(r() * amounts.length)]; since = 0; } } totals.push(sum); } return totals.sort((a, b) => a - b);
}
export const TALENTS = ["next", "back", "until", "budget", "unusual", "forgot", "income"];
export const newNets = (seed = 1) => ({ next: newNet("choice", 15 + K, K, 14, seed), back: newNet("chance", 13 + K, 1, 12, seed), until: newNet("level", 10, 1, 10, seed), forgot: newNet("chance", 10, 1, 8, seed), income: newNet("level", 4, 1, 6, seed) });
export const lessons = (t, end) => { const cache = new Map(), rateAt = (k, i) => { const key = k + ":" + Math.floor(i / 7); if (!cache.has(key)) cache.set(key, rates(t, k, Math.floor(i / 7) * 7)); return cache.get(key); }; return { next: nextRows(t, 0, end), back: backRows(t, 7, end, rateAt), until: dayRows(t, 7, end), forgot: wroteRows(t, 0, end), income: incomeRows(t, 0, Math.floor(end / 7)) }; };
export const teach = (nets, rows, options) => { for (const id of Object.keys(nets)) if (rows[id].length > 5) train(nets[id], rows[id], options); };

/** One week of exams. `before` is what the app knew when it answered, `after` what it knew once the week was over. */
export function examine(nets, before, after, week, seed) {
  const at = week * 7, end = at + 7, r = rng(seed * 101 + week), out = Object.fromEntries(TALENTS.map((id) => [id, []])), past = nextRows(before, 0, at), table = slotTable(past);
  for (const q of nextRows(after, at, end)) { const p = predict(nets.next, q.x), s = table(q.slot), top = (a) => a.indexOf(Math.max(...a)); out.next.push({ gain: log(p[q.y]) - log(s[q.y]), hit: top([...p]) === q.y, simple: top(s) === q.y }); }
  const now = CATEGORIES.map((_, k) => rates(before, k, at));
  for (const q of backRows(after, at, end, (k) => now[k])) out.back.push({ gain: chanceLoss(q.y, q.simple) - chanceLoss(q.y, predict(nets.back, q.x)[0]) });
  const u = usual(before, at); if (u > 0) for (const q of dayRows(after, at, end, u)) out.until.push({ gain: levelLoss(q.y, 1) - levelLoss(q.y, predict(nets.until, q.x)[0]) });
  for (let k = 0; k < K; k++) {
    let monthEnd = at; while (dateOf(monthEnd + 1) !== 1 && monthEnd - at < 31) monthEnd++; monthEnd++;
    const spent = (t, a, b) => { let s = 0; for (let i = Math.max(0, a); i < b; i++) s += t.days[i]?.by[CATEGORIES[k]]?.sum ?? 0; return s; }, first = at - dateOf(at) + 1;
    if (monthEnd - at >= 5 && monthEnd <= after.full.days.length && first >= 0) {
      const mine = play(before, k, at, monthEnd, nets.back, now[k], r), simple = play(before, k, at, monthEnd, null, now[k], r), so = spent(before, first, at), limit = 1.05 * mean(before.purchases.filter((p) => p.category === CATEGORIES[k]).map((p) => p.amount)) * now[k].all * 30;
      if (mine && so < limit) { const over = (a) => (a.filter((v) => so + v > limit).length + 1) / (a.length + 2), y = so + spent(after.full, at, monthEnd) > limit ? 1 : 0; out.budget.push({ gain: chanceLoss(y, over(simple)) - chanceLoss(y, over(mine)) }); }
    }
    const mine = play(before, k, at, end, nets.back, now[k], r), simple = play(before, k, at, end, null, now[k], r);
    if (mine) { const real = spent(after, at, end); if (real > 0) { const rank = (a, v) => a.filter((z) => z < v).length / a.length; out.unusual.push({ mine: [rank(mine, real), rank(mine, 2 * real)], simple: [rank(simple, real), rank(simple, 2 * real)], gain: (rank(mine, 2 * real) - rank(mine, real)) - (rank(simple, 2 * real) - rank(simple, real)) }); } }
  }
  const w0 = wroteRows(before, 0, at), base = (w0.reduce((s, q) => s + q.y, 0) + 1) / (w0.length + 2); for (const q of wroteRows(after, at, end)) out.forgot.push({ gain: chanceLoss(q.y, base) - chanceLoss(q.y, predict(nets.forgot, q.x)[0]) });
  for (const q of incomeRows(after, week, week + 1)) { const s = [...q.past].sort((a, b) => a - b); out.income.push({ gain: levelLoss(q.y, 1) - levelLoss(q.y, predict(nets.income, q.x)[0]), inside: s.length >= 6 ? q.y >= s[0] && q.y <= s.at(-1) : null }); }
  return out;
}
/** Ready when the weekly lead is clearly not luck. */
export function ready(weeks, { least = 6, sure = 2.5, span = 16 } = {}) {
  const g = weeks.slice(-span).filter((w) => w.length > 0).map((w) => w.reduce((t, e) => t + e.gain, 0)); if (g.length < least) return false;
  const m = mean(g), sd = Math.sqrt(g.reduce((t, v) => t + (v - m) ** 2, 0) / (g.length - 1)); return sd > 0 && m / (sd / Math.sqrt(g.length)) >= sure;
}
export { startFrom };
