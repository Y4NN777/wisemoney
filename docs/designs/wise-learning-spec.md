# Wise learns: the model on the phone

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Reference |
| Status   | Proposed, to be accepted by Y4NN before any code |
| Owner    | Y4NN |
| Part of  | `intelligence-overview.md` |
| Rests on | [`data-and-measures.md`](https://github.com/Y4NN777/wise-intelligence/blob/main/docs/forecast/data-and-measures.md) (what was measured, in wise-intelligence), CONTRACT INV-EVT-01/02, INV-EGR-01/02 |

This part turns what the person notes into estimates. It chooses nothing and says nothing: that is `wise-advice-spec.md`.

**In:** the event log. **Out:** for each of the seven data, an estimate, and whether it can be trusted.

## Decided by Y4NN

- The model is trained on the phone, by the person's own use. We keep nothing.
- All seven data feed the training.
- When it has proven itself, the person activates it.
- Same data, same answer.

The rest of this page is a proposal that follows from these four points.

## What already exists

| Already decided or built | Where | What becomes of it |
| --- | --- | --- |
| End-of-month balance, date a budget runs out | FR-AI-05, FR-AI-06 | data 3 and 4 |
| Spending habits and patterns | FR-AI-08, FR-AI-09 | data 1, 2 and 6 |
| Usual purchases, usual category | `domain/frequentPurchases.ts`, `domain/categorySuggestion.ts` | the calculations behind 1 |
| Category model taught by a large one | ADR-0015, accepted, waiting for its dataset | better categories, so better lessons; not a condition |

## The seven data

All seven feed the learning. Whether a network or a calculation answers each question is a separate
matter, below.

| # | Data | From the log | What it teaches | Read by |
| --- | --- | --- | --- | --- |
| 1 | Next expense | time, weekday, category of everyday expenses | the order of a day | network A |
| 2 | What comes back | dates of each category | the gap between two purchases | network B |
| 3 | Everyday spending until the pay | total of each day | the shape of a week and of a pay period | network C |
| 4 | Budget | `budget_created`, `budget_archived`, spending of the month | whether the person slows down near a limit | B: share of the limit already used |
| 5 | Money coming in | income transactions, recurring income | spending right after money arrives | A, B, C: days since the last income; C: its size against the usual one |
| 6 | Unusual spending | the person's answer | a funeral is not a habit | A, B, C: left out of the lessons |
| 7 | Forgotten day | days without entry, the person's answer | an empty day is not a day at 0 F | A, B, C: left out of the lessons |

The effect of 7 was measured once, with a code that was not kept. The effect of 4, 5 and 6 is not: the invented people of wise-intelligence
spend without looking at their income or their budgets.

## The daily table

Everything reads one table, one row per local day, built from the log and never stored.

| Column | Meaning |
| --- | --- |
| `day` | local calendar day |
| `status` | `noted`, `nothing` (confirmed) or `unknown` |
| `everyday` | everyday spending, total and by category, base currency minor units |
| `knownIn`, `knownOut` | recurring items, planned expenses, debts with a date |
| `income` | income that is not recurring |
| `sinceIncome`, `incomeSize` | days since the last main income; its size against the usual one |
| `budgetUsed` | by category, share of the month's limit used when the day began |
| `exceptional` | categories the person marked exceptional that day |

- **Known money** is added on its date and never learned. Transfers between own accounts and goal
  contributions are not spending.
- **Point in time.** A forecast made on Monday reads only what was written by Monday.
- **A day closes three days after it ends.** Before that it is neither learned from nor graded.
- **Main income:** an income of at least half the median income of the last 90 days.
- **The horizon** is the next recurring income. Without one, it is the end of the month, and the weeks
  left count for the low end of the person's usual weekly income, never for its average.

## Events added to the log

A backup restores the learning, and a second device would grow the same one. None of these events changes a balance.

| Event | Payload | Written when |
| --- | --- | --- |
| `day_confirmed_empty` | `{ day }` | "Rien dépensé" |
| `spending_labelled` | `{ categoryId, from, to, label: "usual" \| "exceptional" }` | the answer to an unusual week |
| `learning_changed` | `{ network: "A" \| "B" \| "C" \| "all", state: "on" \| "off" \| "reset" }` | activation, or "Oublier" |

An app version that does not know these types refuses a backup containing them; ADR-0020 settles the message shown.

## Three small networks

Plain JavaScript, no library, one hidden layer, about 900 numbers in all. WebAssembly is not needed at this size: a year is
learned in milliseconds on a computer. It stays an option if a cheap phone is too slow.

| Network | Answers | The calculation it must beat |
| --- | --- | --- |
| A | which category next, at this moment | how often each category is noted near this hour, weekend or not, and how seldom it comes twice a day |
| B | will this category be bought this day | its share of the last 56 days, by weekday and overall |
| C | how much is spent this day | the mean of the last 28 known days, and the mean by weekday |

**No network has proven itself against these calculations** (measured on 2026-12-31): at best A was ready for one person in four, C for
nobody. The calculations answer; the networks stay an idea to prove.

Budget (4) is foreseen from the calculation of B and arithmetic. Income (5), unusual weeks (6) and forgotten days (7) are answered
by a calculation, because the network did not beat it.

## Training

- **Always from the start.** Each training begins from the shared starting point and goes through the closed
  days of the last 52 weeks, in order, with a fixed seed. Wise is then a pure function of the log.
- **When.** Once a week, at the first opening after a week closes, in a worker, while the app is idle.
- **Same numbers on every phone.** `Math.exp`, `log`, `tanh` and `cos` may differ between browsers. The
  networks use their own versions, built from additions and multiplications only.
- **The shared starting point** is made from invented people and the built-in categories, then frozen in the
  app. No user's data ever goes into it (ADR-0015 has the same rule).
- **Never given to a network:** notes, merchants, names, account names.

## The exam

1. Each week, the network and the calculation answer for the week that has just closed, from what was
   written before it began. Then the week becomes a lesson. Two questions are asked day by day and also see what came just before: the next
   expense (earlier purchases of the day) and the forgotten day (whether the day before was written). The calculation sees it too.
2. **Ready:** at least 6 weeks graded, and a lead over the last 16 weeks 3.5 standard errors above zero, over each
   calculation. At 2.5, 8.5 % of networks without merit passed within 26 weeks in a simulation, because the exam is looked at every week.
3. **The person activates it.** Until then, the calculation answers.
4. **Falling back:** when the lead over the last 16 weeks is gone, the calculation answers again and the screen
   says so.
5. Expenses tagged `offered` are not graded: Wise would be marking his own answer.

## The range

The balance at the horizon is shown as a middle and a range. It is replayed 200 times from the person's own
days, with a seed taken from the date. Target: the truth falls inside 80 times out of 100. A first measure gave 67 for
people paid monthly and 75 weekly; its code was not kept, so it is measured again. The range
is widened from the past misses of the same person before
it is shown.

## Where it appears

Settings › Wise: each network (learning, ready, active), the labels given, "Oublier". Without the mascot.

## What is expected

| | Target | Today, on invented people |
| --- | --- | --- |
| Same log, same Wise | identical in Chromium, Firefox and WebKit | not measured in the three |
| A: ready at least once in 26 weeks, for those who note everything | at least 90 % | 19 and 14 % |
| B | at least 50 % | 12 and 8 % |
| C | at least 50 % | 0 and 0 % |
| No habits: ready by mistake | under 5 % | 0 % for the three |
| Range holds the truth | 75 to 85 % | to measure again |
| Shortages announced by C, at equal false alarms | at least as many as the calculation | to measure again |
| Training on a year | under 1 s on a low-end phone | to measure |

- Two groups of 200 invented people; the exam and its table are in
  [wise-intelligence](https://github.com/Y4NN777/wise-intelligence/blob/main/docs/forecast/data-and-measures.md). An earlier page gave 100, 60 and 50 %: the opponents were too weak,
  and B could read the week it was graded on.
- **None of the three is built** until it meets its target. C is the furthest: a mean by weekday does better.
- These networks were taught week after week. Training from the start each time is another regime, to be measured too.
- Invented people compare choices; they prove nothing about real ones. The protection is the exam each
  person's own Wise must pass on their own data.

## Order

| Step | Content | Done when |
| --- | --- | --- |
| 1 | The three events, the daily table | replay, backup and restore give the same table; tests on every column |
| 2 | The calculations | they answer the seven data; same input, same answer |
| 3 | The networks, silent, with their exam | the targets above; same weights in three browsers |
| 4 | Settings › Wise and activation | on, off, fall back and "Oublier" tested |

The calculations are enough for the advice to start. If step 3 fails, steps 1 and 2 stay.

## Limits

- Yearly events (Ramadan, Tabaski, the return to school) are not learned in this version.
- An expense forgotten on a day that has others cannot be seen.
- Until a debt payment names its transaction, a repayment noted by hand looks like everyday spending.
- Someone who changes time zone sees their days cut differently after the change.
