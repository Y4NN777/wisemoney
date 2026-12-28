// node --test "tools/forecast/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { newNet, predict, train } from "./net.mjs";
import { DAY, route } from "./route.mjs";

const start = Date.UTC(2026, 0, 5), hour = 36e5;
const spend = (id, day, amount, extra = {}, written = day) => ({ id, timestamp: start + written * DAY + 12 * hour, type: "transaction_created", payload: { accountId: "a", categoryId: "food", amount: { minorUnits: amount, currency: "XOF" }, direction: "expense", tags: [], ...(written === day ? {} : { occurredAt: start + day * DAY + 12 * hour }), ...extra } });
const at = (events, day) => route(events, { start, asOf: start + day * DAY });

test("an empty day is unknown until the person says nothing was spent", () => {
  const { days } = at([spend("1", 0, 500), { id: "2", timestamp: start + 2 * DAY + hour, type: "day_confirmed_empty", payload: { day: start + 2 * DAY } }], 3);
  assert.deepEqual(days.map((d) => d.status), ["noted", "unknown", "nothing"]);
});
test("a purchase written later is invisible before it was written, then lands on its own day", () => {
  const late = [spend("1", 1, 700, {}, 4)];
  assert.equal(at(late, 3).purchases.length, 0);
  assert.equal(at(late, 5).days[1].spent, 700);
  assert.equal(at(late, 5).purchases[0].hour, null);
});
test("a correction changes the lesson only once it is written", () => {
  const events = [spend("1", 0, 500), { id: "2", timestamp: start + 3 * DAY, type: "transaction_updated", payload: { originalEventId: "1", accountId: "a", categoryId: "food", amount: { minorUnits: 900, currency: "XOF" }, direction: "expense" } }];
  assert.equal(at(events, 2).days[0].spent, 500);
  assert.equal(at(events, 4).days[0].spent, 900);
});
test("known money and money moved between own accounts are never everyday spending", () => {
  const events = [spend("1", 0, 45000, { tags: ["recurring"] }), spend("2", 0, 8000), { id: "3", timestamp: start + 13 * hour, type: "planned_expense_completed", payload: { transactionId: "2" } }, { id: "4", timestamp: start + 14 * hour, type: "transfer_created", payload: { amount: { minorUnits: 10000, currency: "XOF" } } }, spend("5", 0, 600)];
  assert.equal(at(events, 1).days[0].spent, 600);
});
test("a deleted purchase teaches nothing", () => {
  assert.equal(at([spend("1", 0, 500), { id: "2", timestamp: start + 13 * hour, type: "transaction_deleted", payload: { originalEventId: "1" } }], 1).purchases.length, 0);
});
test("the network learns a simple rule", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({ x: Float64Array.of(i % 2, 1 - (i % 2)), y: i % 2 }));
  const net = train(newNet("chance", 2), rows, { epochs: 40, rate: 0.01 });
  assert.ok(predict(net, rows[1].x)[0] > 0.9 && predict(net, rows[0].x)[0] < 0.1);
});
