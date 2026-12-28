/**
 * From the event log to the lessons. Takes decoded events as the app stores them, and only what was written before
 * `asOf`, so a forecast is never graded with answers it could already read.
 */
export const DAY = 864e5;
const OWN_ACCOUNT = new Set(["transfer_created", "goal_contribution"]);

/**
 * One row per everyday expense, one status per day, and the income. Known money (recurring, planned) is set apart.
 * An entry written on another day has a date but no true hour, so its hour is null.
 */
export function route(events, { start, asOf }) {
  const moves = new Map(), planned = new Set(), quiet = new Set();
  for (const e of events) {
    if (e.timestamp >= asOf || OWN_ACCOUNT.has(e.type)) continue;
    const p = e.payload;
    if (e.type === "transaction_created") moves.set(e.id, { at: p.occurredAt ?? e.timestamp, hour: p.occurredAt == null ? new Date(e.timestamp).getUTCHours() : null, amount: Math.abs(p.amount.minorUnits), category: p.categoryId, income: p.direction === "income", known: (p.tags ?? []).includes("recurring") });
    else if (e.type === "transaction_updated" && moves.has(p.originalEventId)) Object.assign(moves.get(p.originalEventId), { amount: Math.abs(p.amount.minorUnits), category: p.categoryId, income: p.direction === "income" });
    else if (e.type === "transaction_deleted") moves.delete(p.originalEventId);
    else if (e.type === "planned_expense_completed") planned.add(p.transactionId);
    else if (e.type === "day_confirmed_empty") quiet.add(Math.floor((p.day - start) / DAY));
  }
  const count = Math.floor((asOf - start) / DAY), days = Array.from({ length: count }, (_, i) => ({ status: quiet.has(i) ? "nothing" : "unknown", spent: 0, income: 0, by: {} })), purchases = [];
  for (const [id, m] of [...moves].sort((a, b) => a[1].at - b[1].at)) {
    const i = Math.floor((m.at - start) / DAY), d = days[i]; if (d == null) continue;
    d.status = "noted"; if (m.income) { if (!m.known) d.income += m.amount; continue; }
    if (m.known || planned.has(id)) continue;
    d.spent += m.amount; const c = (d.by[m.category] ??= { n: 0, sum: 0 }); c.n++; c.sum += m.amount;
    purchases.push({ day: i, hour: m.hour, category: m.category, amount: m.amount });
  }
  return { days, purchases };
}
