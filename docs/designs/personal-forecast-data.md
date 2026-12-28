# The personal forecast: how the data was chosen, and what was measured

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Explanation |
| Status   | Background. What will be built is in `wise-learning-spec.md`, which wins when the two disagree |
| Owner    | Y4NN |
| Builds on | `docs/INTELLIGENCE.md` (guidance needs a layer without a provider key), CONTRACT INV-EVT-01/02, INV-EGR-01/02 |

## Three kinds of money

Only the second one is learned. Mixing them is the first way to get this wrong: a model that sees the
rent as spending learns the rent, and the forecast then counts it twice.

| Kind | Where it is in the log | Treatment |
| --- | --- | --- |
| **Known** | `recurring_item_*`; transactions tagged `recurring`; `planned_expense_*` and the transaction it names; `debt_credit_*` with a due date | added on its date, never learned |
| **Everyday** | every other `transaction_created` with direction `expense` | the target |
| **Exceptional** | everyday spending the person marked exceptional | left out of the lessons, kept in the balance |

Left out: `transfer_created` between own accounts and `goal_contribution` (the money is still theirs).

Two gaps in today's data:

- the quick line can save a transfer or a deposit as an expense (ADR-0017, proposed). The model would
  learn that as spending, so **ADR-0017 comes first**;
- settling a debt does not name the transaction that paid it, so a repayment entered by hand looks like
  everyday spending.

## The daily table

Its columns are in `wise-learning-spec.md`, "The daily table". It is a projection, like the snapshot: rebuilt at unlock, held in
memory, never stored (INV-EVT-02). Two choices behind it need explaining.

### An empty day is not a zero

The log says what was spent, never "nothing today". An empty day is either a day without spending or a
forgotten one, and the two teach opposite things. Diary studies find that people note less as the weeks
pass [4], so this gets worse with time, not better.

- `unknown` days are left out of the lessons, of the exams and of the usual day.
- One question settles it: "Rien dépensé ?", one tap.
- Counting only the days with an entry would drop the true zeros and make the forecast too high. The
  question is therefore part of the model's data, not a detail of the interface.
- An entry forgotten on a day that has others cannot be seen. A balance correction
  (`account_opening_balance_corrected`) shows that money went unrecorded, and how much, but not when.

### Two clocks

A transaction has the date it happened (`occurredAt`) and the date it was written (the event's
`timestamp`). A forecast made on Monday may only use what was written by Monday; otherwise the exam is
graded with answers the model has already seen. This is point-in-time correctness [5], and the log gives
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
| 5 money coming in | 3 / 3 % | 0 / 0 % | 0 / 0 % | 0 / 0 % |
| 6 unusual | 18 / 38 % | 10 / 13 % | 0 / 5 % | 25 / 33 % |
| 7 forgotten | 25 / 40 % | 30 / 53 % | 28 / 35 % | 20 / 30 % |

- **Use is felt.** In 1, 2 and 3 the person who notes more gets a better Wise, sooner.
- **1 comes first.** After 8 weeks it is ready for 63 % of those who note everything, and its first guess
  is right 80 % of the time against 73 % for the simple calculation.
- **From nothing, 1 is ready for nobody at 13 weeks**; 2 almost never is within 26 weeks.
- **4, 6 and 7 are not proven.** They pass almost as often for people without habits, so the network adds
  nothing dependable. The simple calculation already tells a doubled week from a normal one well (0.85,
  where 0.5 is chance).
- **5 is a range.** The simple one held the real week 79 % of the time.
- This table asks which question a network answers better. It does not say which data helps the learning:
  the invented people spend without looking at their income or their budgets.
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

## Sources

Read in part: 1 (method and data sections), 3 (abstract and conclusion). The others were read as search
summaries or catalogue pages only, and must be read before the ADR relies on them.

1. Brando et al., BBVA, 2018, *Uncertainty Modelling in Deep Networks: Forecasting Short and Noisy Series*: https://arxiv.org/abs/1807.09011
2. Olafsson and Pagel, *The Liquid Hand-to-Mouth*, citing Gelman et al. 2014: https://files.consumerfinance.gov/f/documents/Panel_1_A_Michaela_Pagel.pdf
3. *Mean-Based Error Measures for Intermittent Demand Forecasting*: https://arxiv.org/abs/1310.5663
4. Payment diary study, Germany: https://surveyinsights.org/?p=4563
5. Microsoft, point-in-time joins: https://learn.microsoft.com/en-us/azure/machine-learning/offline-retrieval-point-in-time-join-concepts
