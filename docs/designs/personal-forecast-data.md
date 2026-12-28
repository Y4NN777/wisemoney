# The personal forecast: what the hare predicts, and from which data

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Explanation |
| Status   | Proposed. Nothing here is built in the app; an ADR follows once the open decisions are taken |
| Owner    | Y4NN |
| Builds on | `docs/INTELLIGENCE.md` (guidance needs a layer without a provider key), CONTRACT INV-EVT-01/02, INV-EGR-01/02 |

## In one line

Seven predictions made on the phone from the person's own log. Very small neural networks, one set per
person, learn the ones where learning helps; plain arithmetic gives the others. Each prediction is
examined on its own and unlocked on its own.

## The seven predictions

| # | Question | Example | Made by |
| --- | --- | --- | --- |
| 1 | What will be noted next? | Monday, 7 a.m.: offers "Essence, 1 000 F" in one tap | network |
| 2 | What comes back soon? | airtime every six days, so tomorrow | network |
| 3 | How much until the pay? | the likely balance, its low and high, the day it may run out | network |
| 4 | Will this budget break? | "Repas" passes its limit around the 19th | 2, then arithmetic |
| 5 | Is this week unusual? | transport is twice its normal range | arithmetic |
| 6 | Was a day forgotten? | this person almost always writes on Mondays | arithmetic first; the network adds little |
| 7 | What may come in? | between 20 000 and 45 000 F a week, for irregular income | arithmetic: a range, not a date |

"Made by" follows the measurements below, not a preference: a network that does not beat the simple
calculation is not shipped. Nothing predicts the date of a breakdown or an illness. No prediction gives advice.

## From the log to each lesson

Most predictions need no labelling: the next entries are the answers.

| # | Read from the log | One lesson | The answer |
| --- | --- | --- | --- |
| 1 | everyday expenses: hour, weekday, category, the one before | one purchase | its category |
| 2 | dates of each category | one day and one category: days since the last one, usual gap | bought or not |
| 3 | daily table, known money | one day | spending against the usual day |
| 4 | 2, amounts, `budget_created` | none of its own | over the limit at month end |
| 5 | weekly totals per category | none | none in the log; "C'est normal" in one tap would give it |
| 6 | status of each day | one day | something written, or nothing confirmed |
| 7 | income without the `recurring` tag | one week | income against the usual week |

- The only new thing to store is the evening answer: an event `day_confirmed_empty` (new type, in the ADR).
- An entry's hour is when it was **written**. For prediction 1 that is the right hour, since the offer appears
  when the person comes to write. An entry dated to another day has no true hour and is left out of 1.
- The shared starting point knows only the built-in categories. A category of one's own starts from nothing.
- Once 1 makes an offer, people may accept it out of habit and teach it its own answer. Its exam must keep
  some entries without an offer.

## Three kinds of money

Only the second one is learned. Mixing them is the first way to get this wrong: a model that sees the
rent as spending learns the rent, and the forecast then counts it twice.

| Kind | Where it is in the log | Treatment |
| --- | --- | --- |
| **Known** | `recurring_item_*`; transactions tagged `recurring`; `planned_expense_*` and the transaction it names; `debt_credit_*` with a due date | added on its date, never learned |
| **Everyday** | every other `transaction_created` with direction `expense` | the target |
| **Exceptional** | an everyday expense far above the person's usual day | capped for learning, kept in the balance |

Left out: `transfer_created` between own accounts and `goal_contribution` (the money is still theirs).

Two gaps in today's data:

- the quick line can save a transfer or a deposit as an expense (ADR-0017, proposed). The model would
  learn that as spending, so **ADR-0017 comes first**;
- settling a debt does not name the transaction that paid it, so a repayment entered by hand looks like
  everyday spending.

## The daily table

The model never reads the log. It reads one row per local day, built from the log:

| Column | Meaning |
| --- | --- |
| `day` | local calendar day |
| `everyday` | everyday spending, in the base currency's minor units |
| `knownIn`, `knownOut` | known money of that day |
| `status` | `noted`, `nothing` (confirmed zero) or `unknown` |
| `sincePay`, `toPay` | days since the last pay and until the next one |

It is a projection, like the snapshot: rebuilt at unlock, held in memory, never stored (INV-EVT-02).

### An empty day is not a zero

The log says what was spent, never "nothing today". An empty day is either a day without spending or a
forgotten one, and the two teach opposite things. Diary studies find that people note less as the weeks
pass [5], so this gets worse with time, not better.

- `unknown` days are left out of the lessons, of the exams and of the usual day.
- One question in the evening settles it: "Rien dépensé aujourd'hui ?", one tap.
- Counting only the days with an entry would drop the true zeros and make the forecast too high. The
  question is therefore part of the model's data, not a detail of the interface.
- An entry forgotten on a day that has others cannot be seen. A balance correction
  (`account_opening_balance_corrected`) shows that money went unrecorded, and how much, but not when.

### Two clocks

A transaction has the date it happened (`occurredAt`) and the date it was written (the event's
`timestamp`). A forecast made on Monday may only use what was written by Monday; otherwise the exam is
graded with answers the model has already seen. This is point-in-time correctness [6], and the log gives
it for free: replay the events up to that moment.

- A day closes three days after it ends. Late entries are normal; before that the day is neither
  learned from nor graded. Three is a guess, to be set from real use.
- Edits and deletions arrive as later events, so they correct future lessons and leave past exams alone.
- A recurring payment confirmed for a past date takes that date as its `timestamp`, so its real entry
  time is lost. It is known money, so the model is not affected.

## The lesson of prediction 3

One lesson is one closed day: twelve numbers and one answer.

| Numbers | What |
| --- | --- |
| 7 | the weekday |
| 2 | just after the pay (fades in a few days, fades in a week or so) |
| 2 | just before the next pay |
| 1 | position between the two pays |
| answer | `everyday` divided by the usual day, the mean of the last 28 known days |

- **Why divide.** The shape of the week is shared by someone who spends 1,000 a day and someone who
  spends 10,000. BBVA scales each customer's series the same way before learning [1].
- **Why the pay.** Studies of finance-app data report a sharp rise in spending on pay day [2]. They cover
  richer countries with regular pay; whether it holds here is to be checked.
- **Never given to any network:** notes, merchants, names, places, account names. Categories go to 1 and 2 only.
- **Later:** Ramadan, Tabaski, the return to school. They come once a year, so one person's history
  cannot teach them; only a shared starting point or a known date can.

## Learning and being examined

1. Each week the model writes down its forecast for the next seven days.
2. When those days close, it is graded, then trained on them. No day is ever used to grade a model that
   has learned from it.
3. The opponent is "every day like the last 28 on average".
4. The grade is the Poisson deviance. Mean absolute error is avoided: with many empty days it can rank
   a forecast of zero first [3].
5. It is **ready** after 8 weeks at least, when its lead over the last 16 weeks is two standard errors
   above zero. It goes back to learning when that falls under half of one.
6. When it is not ready, the simple calculation answers. It is there from the first day.

Still to do: check that the shown range holds the truth as often as it claims, and widen it when it does
not. Adaptive conformal inference [4] does this one day at a time, with a single number to keep.

## What is kept

| | Kept | Where |
| --- | --- | --- |
| Event log | yes | as today |
| Daily table | no | rebuilt |
| Weights (about 900 numbers) and exam results | cache only | sealed with the master key, in a store of their own |

The hare can be **rebuilt from the log**: same events, same seed, same lessons. So it needs no backup and
nothing extra to synchronise; a second device grows the same one. Small rounding differences between
browsers are possible and must be tested.

## What was measured

### The seven predictions, by how much is noted

40 invented people per column, 26 weeks, starting from a shared point. Code and tests: `tools/forecast/`
(`node tools/forecast/exam.mjs 40`). Share of people for whom the network beat the simple calculation
clearly, at 13 / 26 weeks:

| # | Notes everything (17 a week) | Notes 60 % (10 a week) | Notes 25 % (4 a week) | No habits |
| --- | --- | --- | --- | --- |
| 1 next | **90 / 100 %** | 70 / 88 % | 58 / 70 % | 0 / 0 % |
| 2 comes back | 28 / 60 % | 5 / 28 % | 0 / 15 % | 0 / 18 % |
| 3 until the pay | 18 / 50 % | 10 / 23 % | 3 / 3 % | 3 / 5 % |
| 4 budget | 15 / 30 % | 5 / 28 % | 0 / 28 % | 18 / 35 % |
| 5 unusual | 18 / 38 % | 10 / 13 % | 0 / 5 % | 25 / 33 % |
| 6 forgotten | 25 / 40 % | 30 / 53 % | 28 / 35 % | 20 / 30 % |
| 7 income | 3 / 3 % | 0 / 0 % | 0 / 0 % | 0 / 0 % |

- **Use is felt.** In 1, 2 and 3 the person who notes more gets a better hare, sooner.
- **1 comes first.** After 8 weeks it is ready for 63 % of those who note everything, and its first guess
  is right 80 % of the time against 73 % for the simple calculation.
- **From nothing, 1 is ready for nobody at 13 weeks**; 2 almost never is within 26 weeks.
- **4, 5 and 6 are not proven.** They pass almost as often for people without habits, so the network adds
  nothing dependable. The simple calculation already tells a doubled week from a normal one well (0.85,
  where 0.5 is chance).
- **7 is a range.** The simple one held the real week 79 % of the time.
- The passing rule is stricter here than below (at least 6 weeks, 2.5 standard errors, counted by week), so
  the two tables cannot be compared line by line.

### Prediction 3 alone: the starting point and the forgotten days

100 invented people of each kind, one year each, none used for tuning. "Ready" is the rule above.

| Starting point and data | Paid monthly: ready at 3 / 6 / 12 months | Paid weekly | No rhythm (should stay at 0) |
| --- | --- | --- | --- |
| From nothing | 3 / 15 / 64 % | 22 / 62 / 87 % | 0 / 0 / 1 % |
| **From a shared starting point** | **40 / 59 / 85 %** | **55 / 75 / 91 %** | 0 / 0 / 0 % |
| From nothing, 1 day in 5 forgotten and read as zero | 2 / 6 / 39 % | 11 / 45 / 79 % | 0 / 0 / 1 % |
| From nothing, the same days marked unknown | 2 / 8 / 57 % | 10 / 52 / 78 % | 0 / 0 / 1 % |

- Forgotten days read as zero make the forecast **20 to 25 % too low**. Marked unknown, the error of
  the total stays within 2 %.
- The starting point was learned from 240 other invented people, then adjusted by each person's days. It is
  frozen in the app; no user's data goes into it (ADR-0015 has the same rule).
- **Limit.** The same program invented the people who taught the starting point and those who tested it,
  and it was written with a pay effect in it. The real gain will be smaller. These numbers compare
  choices; they do not promise a result.

## Real data to test on

| Source | Content | Access |
| --- | --- | --- |
| Kenya Financial Diaries 2012-2013 [7] | daily cash flows of 298 low-income households, about a year, five areas | Harvard Dataverse; terms not read yet |
| CGAP Smallholder Diaries, Tanzania 2014-2015 [8] | 71,016 cash-flow rows, farming households | World Bank Microdata Library, direct access; terms to accept |

They are households rather than one person with an app, recorded by interviewers, more than ten years
old, and not from Burkina Faso. They are still real, African and irregular, which the invented people are not. They
serve to **test**; using them to build the shipped starting point depends on their terms.

## Order of work

1. Read the terms, then replay the diaries through the same exam. **Stop here if the model does not beat
   the simple calculation on real households.**
2. ADR for the personal forecast.
3. ADR-0017, so that transfers stop being saved as spending.
4. The daily table, its three statuses and the evening question.
5. The simple calculations, one at a time, each only once someone has been seen to need it (see below).
6. The network of 1, learning silently, then its exam and its activation. Then 2 and 3.

## What is assumed, not known

The measurements say what can be predicted. They do not say what anyone will use.

- A prediction is built only when it helps at a moment that already exists: opening the app to note an
  expense, or looking at a budget one has set.
- Anything that asks for a new habit waits until real people have been seen doing it. The evening question
  is in this case. A "what if I buy this" question was drawn and removed: nobody had asked for it.

## Where prediction 1 plugs in

The capture sheet already shows three buttons with the person's most frequent purchases
(`src/domain/frequentPurchases.ts`). They are the same at 7 a.m. and at 9 p.m. Prediction 1 changes which
three are shown, by hour and weekday. No new screen, no new gesture.

1. The person opens the sheet: the network ranks the purchases. Nothing is trained at that moment.
2. They save, with a button or by hand. The event is written as today, and it is the answer to the exam.
3. When the app is idle, a worker trains on the closed days.
4. Until the exam is passed, the sheet keeps today's three buttons and the network only notes what it
   would have shown. If it later does worse, today's buttons come back.

- **The opponent is these three buttons**, not only the count by time of day used in `tools/forecast/`.
  That comparison has not been run.
- It orders buttons. It never saves a movement by itself.
- The weights need a store of their own: a write to `appSettings` reloads every financial query
  (`containsFinancialMutation`) and goes into the backup.

## Open decisions

- A shared starting point, or a hare that starts from nothing.
- The evening question "Rien dépensé aujourd'hui ?".
- What people without a fixed pay see in 3: a date they choose, or the end of the month.

## Sources

Read in part: 1 (method and data sections), 3 (abstract and conclusion). The others were read as search
summaries or catalogue pages only, and must be read before the ADR relies on them.

1. Brando et al., BBVA, 2018, *Uncertainty Modelling in Deep Networks: Forecasting Short and Noisy Series*: https://arxiv.org/abs/1807.09011
2. Olafsson and Pagel, *The Liquid Hand-to-Mouth*, citing Gelman et al. 2014: https://files.consumerfinance.gov/f/documents/Panel_1_A_Michaela_Pagel.pdf
3. *Mean-Based Error Measures for Intermittent Demand Forecasting*: https://arxiv.org/abs/1310.5663
4. Gibbs and Candès, 2021, *Adaptive Conformal Inference Under Distribution Shift*: https://arxiv.org/abs/2106.00170
5. Payment diary study, Germany: https://surveyinsights.org/?p=4563
6. Microsoft, point-in-time joins: https://learn.microsoft.com/en-us/azure/machine-learning/offline-retrieval-point-in-time-join-concepts
7. FSD Kenya: https://fsdkenya.org/dataset/kenya-financial-diaries-2012-2013-all-transactions
8. World Bank: https://microdata.worldbank.org/catalog/2554
