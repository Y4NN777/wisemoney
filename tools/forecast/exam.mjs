/** node tools/forecast/exam.mjs [people]: teaches a shared start, then examines each talent on people it has never met. */
import { person, START } from "./people.mjs";
import { DAY, route } from "./route.mjs";
import { examine, features, lessons, newNets, ready, startFrom, TALENTS, teach } from "./talents.mjs";
const people = Number(process.argv[2] ?? 40), WEEKS = 26, FIRST = 2, TAUGHT_BY = 60;
const at = (events, week) => features(route(events, { start: START, asOf: START + week * 7 * DAY }));
const shared = newNets(3);
for (let round = 0; round < 3; round++) for (let s = 0; s < TAUGHT_BY; s++) teach(shared, lessons(at(person(9000 + s, { habit: s % 6 ? 1 : 0 }).events, WEEKS), WEEKS * 7), { epochs: 1, rate: 0.002, decay: 0.002, seed: s });
const groups = { "notes all": { noted: 0.97 }, "notes 60%": { noted: 0.6 }, "notes 25%": { noted: 0.25 }, "no habits": { noted: 0.97, habit: 0 } };
for (const start of ["shared", "blank"]) for (const [name, options] of Object.entries(groups)) {
  const when = Object.fromEntries(TALENTS.map((id) => [id, []])), all = Object.fromEntries(TALENTS.map((id) => [id, []])); let perWeek = 0;
  for (let p = 1; p <= people; p++) {
    const { events } = person(p, options), nets = start === "shared" ? Object.fromEntries(Object.entries(shared).map(([id, net]) => [id, startFrom(net)])) : newNets(p), book = Object.fromEntries(TALENTS.map((id) => [id, []])), full = at(events, WEEKS); perWeek += events.length / WEEKS;
    for (let w = FIRST; w < WEEKS; w++) {
      const before = at(events, w), after = { ...at(events, w + 1), full }, rows = lessons(before, w * 7); teach(nets, rows, { epochs: 2, rate: start === "shared" ? 0.001 : 0.003, decay: start === "shared" ? 0 : 0.05, seed: p });
      const marks = examine(nets, before, after, w, p); for (const id of TALENTS) { book[id].push(marks[id]); if (w >= 8) all[id].push(...marks[id]); if (when[id][p] == null && ready(book[id])) when[id][p] = w + 1; }
    }
  }
  const share = (a, f) => Math.round(100 * a.filter(f).length / Math.max(1, a.length)) + "%", by = (id, w) => Math.round(100 * when[id].filter((x) => x != null && x <= w).length / people);
  const auc = (key) => { let s = 0, n = 0; const e = all.unusual; for (let i = 0; i < Math.min(4000, e.length); i++) { const a = e[i][key][1], b = e[(i * 7919 + 1) % e.length][key][0]; s += a > b ? 1 : a === b ? 0.5 : 0; n++; } return (s / n).toFixed(2); };
  console.log(start + " | " + name + " | " + (perWeek / people).toFixed(0) + " entries a week\n" + TALENTS.map((id) => "  " + id.padEnd(8) + " ready at 8/13/26 weeks: " + [8, 13, 26].map((w) => by(id, w)).join("/") + "%  mean gain " + (all[id].reduce((t, e) => t + e.gain, 0) / Math.max(1, all[id].length)).toFixed(3) + (id === "next" ? "  right first time " + share(all.next, (e) => e.hit) + " (simple " + share(all.next, (e) => e.simple) + ")" : id === "unusual" ? "  tells a doubled week apart " + auc("mine") + " (simple " + auc("simple") + ")" : id === "income" ? "  real week inside the range " + share(all.income.filter((e) => e.inside != null), (e) => e.inside) : "")).join("\n"));
}
