# The personal forecast: what the hare predicts, and from which data

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Explanation |
| Status   | Proposed. Nothing here is built in the app; an ADR follows once the open decisions are taken |
| Owner    | Y4NN |
| Builds on | `docs/INTELLIGENCE.md` (guidance needs a layer without a provider key), CONTRACT INV-EVT-01/02, INV-EGR-01/02 |

## In one line

A very small neural network, one per person, trained on the phone, that answers one question: **how much
will everyday spending be on each day until the next pay?** The rest is arithmetic.

## What it predicts

| | |
| --- | --- |
| Input | one day: its weekday, and where it falls between two pays |
| Output | the expected spending of that day, as a multiple of the person's usual day (1 = as usual) |
| Range | the person's own past errors, replayed around that number |
| Shown | the likely balance, its low and high, and the day it may run out |

It does **not** predict irregular income, large one-off purchases, spending per category, or why someone
spends. It gives no advice. Irregular income is the first candidate for a second model, because many
people here have no fixed pay day; until then the forecast needs a known pay or a chosen date.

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

## The lesson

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
- **Never given to the model:** notes, merchants, names, places, categories, account names.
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
| Weights (169 numbers) and exam results | cache only | sealed with the master key, like the settings |

The hare can be **rebuilt from the log**: same events, same seed, same lessons. So it needs no backup and
nothing extra to synchronise; a second device grows the same one. Small rounding differences between
browsers are possible and must be tested.

## What was measured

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
5. The simple forecast and "Et si j'achète…", useful on their own.
6. The model, learning silently, then its exams and its activation.

## Open decisions

- A shared starting point, or a hare that starts from nothing.
- The evening question "Rien dépensé aujourd'hui ?".
- What people without a fixed pay see: a date they choose, or the end of the month.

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
