# Wise: specification of the mentor

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Reference |
| Status   | Proposed, to be accepted by Y4NN before any code |
| Owner    | Y4NN |
| Rests on | `personal-forecast-data.md` (what was measured), ADR-0017 (kind of movement), CONTRACT INV-EVT-01/02, INV-EGR-01/02 |

This is the one description of Wise. When code or another document disagrees with it, this one is
changed first.

## 1. What Wise is

Wise is a mentor who lives on the phone. He knows the person's habits, sees trouble coming, gives one
piece of advice at a time, says where it comes from, and checks later whether things went better.

```
the person notes → Wise learns → Wise foresees → fixed rules choose → Wise speaks → Wise checks
```

Four rules hold everywhere:

1. **Nothing leaves the phone.** No request, no model, no statistic (INV-EGR-01/02).
2. **Same log, same day, same Wise.** Whatever he says can be recomputed from the event log.
3. **Networks estimate, rules decide.** A network never chooses what is said.
4. **He never acts alone.** He saves nothing and moves no money without a tap.

## 1b. What already exists, and what Wise does with it

Wise is not a new idea beside the product: the SRS asked for most of it in June. Until now those requirements were met only
for people who bring their own provider key, so almost nobody has them.

| Already decided or built | Where | With Wise |
| --- | --- | --- |
| Concrete recommended actions, budget adjustments | SRS FR-AI-03 | the plans of section 6 |
| Risks: overspending, budget running out, shortfall | FR-AI-04, `DashboardAlert` in `analytics/dashboard.ts` | situations 3 and 4; the same subject is never shown twice |
| End-of-month balance, date a budget runs out | FR-AI-05, FR-AI-06 | data 3 and 4 |
| Spending habits and patterns | FR-AI-08, FR-AI-09 | data 1, 2 and 6 |
| What-if simulation | FR-AI-07, **after the MVP** | not built |
| Monthly summary | FR-AI-02 | not in this version |
| Answers that use the person's own data | FR-LRN-02, own key only (ADR-0013, point 3) | "Chez vous", computed on the phone, for everyone. The Assistant keeps the own-key path |
| A lesson at the right moment | FR-LRN-03, `literacy/tips.ts` | "Pourquoi ?" on a situation |
| Learner progress kept on the phone | FR-LRN-04, after the MVP; `tutor-knowledge-proposal.md` section 11 | only the lessons seen |
| One message chosen by priority | `ui/Home/homeNudge.ts` | extended, not replaced |
| When not to bother someone | `src/coach/`: one per session, two a week, 14 days of silence after three refusals | same limits for situations 7 to 10; the coach explains the app, Wise the money, and they never speak together |
| Usual purchases, usual category | `domain/frequentPurchases.ts`, `domain/categorySuggestion.ts` | the calculations behind 1 |
| Category model taught by a large one | ADR-0015, accepted, waiting for its dataset | better categories, so better lessons; not a condition |
| Words and corrections of the person | ADR-0018, proposed | the voice specification, step 4 |
| Daily push without financial data | ADR-0016, proposed | not used by Wise in this version |

## 2. The seven data

All seven feed the learning. Whether a network or a calculation answers each question is a separate
matter (section 5).

| # | Data | From the log | What it teaches | Read by |
| --- | --- | --- | --- | --- |
| 1 | Next expense | time, weekday, category of everyday expenses | the order of a day | network A |
| 2 | What comes back | dates of each category | the gap between two purchases | network B |
| 3 | Everyday spending until the pay | total of each day | the shape of a week and of a pay period | network C |
| 4 | Budget | `budget_created`, `budget_archived`, spending of the month | whether the person slows down near a limit | B: share of the limit already used |
| 5 | Money coming in | income transactions, recurring income | spending right after money arrives | A, B, C: days since the last income; C: its size against the usual one |
| 6 | Unusual spending | the person's answer (section 4) | a funeral is not a habit | A, B, C: left out of the lessons |
| 7 | Forgotten day | days without entry, the person's answer | an empty day is not a day at 0 F | A, B, C: left out of the lessons |

The effect of 7 is measured. The effect of 4, 5 and 6 is not: the invented people of `tools/forecast/`
spend without looking at their income or their budgets.

## 3. The daily table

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

## 4. What is added to the log

Everything that shapes Wise is an event, so a backup restores him and a second device would grow the same
one. None of these events changes a balance.

| Event | Payload | Written when |
| --- | --- | --- |
| `budget_limits_changed` | `{ changes: [{ budgetId, limit }], adviceEventId }` | "Ajuster mes budgets" |
| `day_confirmed_empty` | `{ day }` | "Rien dépensé" |
| `spending_labelled` | `{ categoryId, from, to, label: "usual" \| "exceptional" }` | the answer to an unusual week |
| `advice_shown` | `{ situation, subjectId, adviceId, until }` | once per advice, not at each display |
| `advice_answered` | `{ adviceEventId, answer: "accepted" \| "declined" }` | a tap |
| `learning_changed` | `{ network: "A" \| "B" \| "C" \| "all", state: "on" \| "off" \| "reset" }` | activation, or "Oublier" |

An expense saved from Wise's offer carries the tag `offered`. An app version that does not know these types
refuses a backup containing them; the ADR settles the message shown.

## 5. Learning

### Three small networks

Plain JavaScript, no library, one hidden layer, about 900 numbers in all.

| Network | Answers | The calculation it must beat |
| --- | --- | --- |
| A | which category next, at this moment | how often each category is noted at this time of day |
| B | will this category be bought this day | its share of the last 56 days, by weekday |
| C | how much is spent this day | the mean of the last 28 known days |

Budget (4) is foreseen with B and arithmetic. Income (5), unusual weeks (6) and forgotten days (7) are answered
by a calculation, because the network did not beat it.

### Training

- **Always from the start.** Each training begins from the shared starting point and goes through the closed
  days of the last 52 weeks, in order, with a fixed seed. Wise is then a pure function of the log.
- **When.** Once a week, at the first opening after a week closes, in a worker, while the app is idle.
- **Same numbers on every phone.** `Math.exp`, `log`, `tanh` and `cos` may differ between browsers. The
  networks use their own versions, built from additions and multiplications only.
- **The shared starting point** is made from invented people and the built-in categories, then frozen in the
  app. No user's data ever goes into it (ADR-0015 has the same rule).
- **Never given to a network:** notes, merchants, names, account names.

### The exam

1. Each week, the network and the calculation answer for the week that has just closed, from what was
   written before it began. Then the week becomes a lesson.
2. **Ready:** at least 6 weeks graded, and a lead over the last 16 weeks 2.5 standard errors above zero.
3. **The person activates it.** Until then, the calculation answers.
4. **Falling back:** when the lead over the last 16 weeks is gone, the calculation answers again and the screen
   says so.
5. Expenses tagged `offered` are not graded: Wise would be marking his own answer.

### The range

The balance at the horizon is shown as a middle and a range. It is replayed 200 times from the person's own
days, with a seed taken from the date. Target: the truth falls inside 80 times out of 100. Today it is 67 for
people paid monthly and 75 weekly, so the range is widened from the past misses of the same person before
it is shown.

## 6. The mentor

One function, `(snapshot, daily table, answers, now) → one message or none`. The first line of the table that
applies wins. The thresholds are starting values, kept in one file.

| Order | Situation | Applies when | Silent when |
| --- | --- | --- | --- |
| 1 | **Payment due** | as today in `homeNudge` | never |
| 2 | **Money owed to you** | as today in `homeNudge` | never |
| 3 | **Money will run short** | the middle of the forecast falls below zero before the horizon | under 28 known days; horizon less than 3 days away |
| 4 | **Budget will break** | spent so far plus the foreseen rest is above the limit | under 28 known days, or fewer than 4 purchases in the category; already over (the budget card says it) |
| 5 | **It went better** | an accepted advice has reached its date and its check passes | already said |
| 6 | **Money has arrived** | a main income in the last 2 days and nothing set aside since | the person has no active goal |
| 7 | **Unusual week** | a category above its 8-week maximum and 1.5 times its median | under 8 complete weeks; week already labelled |
| 8 | **Doubtful day** | the last day without entry, at most 3 days old; today counts from 7 p.m. | the person writes on fewer than 6 of 10 such weekdays |
| 9 | **Comes back** | at least 4 purchases at regular gaps, and 90 % of the gap has passed | gaps too uneven (deviation above 35 % of the mean) |
| 10 | **Next expense** | one category holds at least 60 % of the chances at this moment | already noted today; fewer than 8 past uses |
| – | None of these | the tip of the day, as today | hidden by the person |

### What he says

| Situation | French | English | Taps |
| --- | --- | --- | --- |
| 3 | À ce rythme, il manquera environ {amount} avant le {date}. | At this pace, you will be about {amount} short before {date}. | the plan’s button · Pourquoi ? |
| 4 | Budget {name} : dépassé vers le {date}. | {name} budget: over by {date}. | the plan’s button · Pourquoi ? |
| 5, for 3 | Vous avez tenu jusqu’au {date}. | You made it to {date}. | – |
| 5, for 4 | Vous avez tenu votre budget {name}. | You kept to your {name} budget. | – |
| 6 | Votre argent est arrivé. | Your money has arrived. | Mettre de côté · Pas cette fois |
| 7 | {category} : {amount} cette semaine. D’habitude, {low} à {high}. | {category}: {amount} this week. Usually {low} to {high}. | C’est normal · Exceptionnel |
| 8 | Rien dépensé {day} ? | Nothing spent {day}? | Rien dépensé · Noter |
| 9 | {category} : d’habitude tous les {n} jours. La dernière fois, il y a {m} jours. | {category}: usually every {n} days. Last time, {m} days ago. | Noter |
| 10 | Comme d’habitude ? {note}, {amount} | The usual? {note}, {amount} | Noter · Autre chose |

### What he advises: a plan with figures

An advice names what to change, by how much, and does it in one tap. A sentence alone is not an advice.
Situations 3, 4 and 6 carry one. The rule behind each comes from a lesson; the figures come from the phone.

**4. A budget will break.** The missing amount is the foreseen spending minus the limit.

1. *Move.* Take from the other budgets of the month what they are not foreseen to use, the largest spare first,
   rounded down to 500 F. A budget is never cut below what it is foreseen to need.
2. *Slow down.* If that is not enough, spread the rest over the days left. Never ask for more than a quarter less
   per day than now: beyond that nobody holds.
3. *Say the budget is too low.* If 1 and 2 do not cover it, propose the limit the person really needs, the median
   of the last three months, for next month.

Worked example, 16 days before the end of the month:

| Budget | Limit | Spent | Pace | Foreseen | Spare |
| --- | --- | --- | --- | --- | --- |
| Repas | 40 000 | 24 800 | 1 750 a day | 52 800 | **12 800 short** |
| Transport | 25 000 | 9 000 | 640 a day | 19 240 | 5 500 |
| Loisirs | 10 000 | 3 500 | 250 a day | 7 500 | 2 500 |

> Prenez 5 500 F sur Transport et 2 500 F sur Loisirs. Repas passe à 48 000 F, soit 1 450 F par jour au lieu de 1 750.
> **[Ajuster mes budgets]** [Autre solution] [Pourquoi ?]

The total stays at 75 000 F. "Autre solution" gives the next plan that works.

**3. Money will run short.** In this order, until the gap is closed:

1. *Postpone* planned expenses of low, then medium priority to after the next income: "Reportez Chaussures (15 000 F)
   après le 28." **[Reporter]**
2. *Ask back* money owed whose date has passed: "Awa vous doit 12 500 F depuis le 10." **[Voir]**
3. *Slow down* on the categories the person has budgeted as leisure or left without a budget, by a quarter at most.
4. If a gap remains, say the amount and stop. He never suggests borrowing.

**6. Money has arrived.** The amount is the smallest of: what the nearest goal needs per pay period, and what is left
at the horizon in the low end of the range. Rounded down to 500 F; nothing is said under 500 F.
"Mettez 5 000 F sur Moto." **[Mettre de côté]** opens the contribution, filled in.

| Situation | Lesson behind the rule | Check |
| --- | --- | --- |
| 3 | `essential-and-non-essential` | the balance never fell below zero before the horizon |
| 4 | `stick-to-your-budget` | spending at the end of the month within the adjusted limit |
| 6, regular income | `pay-yourself-first` | a goal contribution within 3 days |
| 6, irregular income, above the average month | `irregular-income` | a goal contribution within 14 days |

- **Nothing changes before the tap**, and every tap can be undone.
- **Moving a limit** needs a new event, `budget_limits_changed { changes: [{ budgetId, limit }], adviceEventId }`:
  one event for all the budgets, so a plan is never half applied. Today a limit can only be archived and recreated.
- **Repetition.** The same situation on the same subject speaks once per budget month or pay period.
- **Declined** ("Pas cette fois"): silent on this situation for 14 days.
- **Accepted, then failed:** no reproach; next time he starts from the next plan. Failed twice: he states the fact alone.
- "It went better" says what happened. It does not claim that the advice caused it.
- He never says what to invest in, which loan to take or what to buy.

## 7. Where it appears

| Place | What |
| --- | --- |
| Home, under the balance | the message of section 6, one at a time, with his head |
| Home, chart | the forecast to the horizon, middle and range |
| Plan, a budget | "dépassé vers le {date}", without the mascot |
| Settings › Wise | each network: learning, ready, active; the labels given; "Oublier" |

Activity, Plan and Settings stay without the mascot. The balance forecast is hidden under 28 known days.

## 7b. Wise and WiseLearn

WiseLearn knows finance and is remote. Wise knows the person and is local. **They meet on the screen, never on the
server.** INV-EGR-04 and the closed schema of `api/learn` do not change.

1. "Pourquoi ?" opens WiseLearn with a general question already typed, one per situation, written in advance. The
   person sends it. This is how the tip of the day works already.
2. The answer comes back with the lessons it used (`meta.lessons[].id`, sent today).
3. Under the answer, the phone adds a block **"Chez vous"**: the plan of section 6 for the lesson that matches, with its
   button. It is marked "Calculé sur votre téléphone, jamais envoyé", is not part of the conversation, and is never
   put in `history`.
4. The tap goes to the log. Wise checks later.

- First version: the four lessons of section 6. An answer without one of them has no block.
- The person may type a figure themselves; it then goes with the question, as the consent notice says.
- Google receives the question, so it can guess the subject.

### How WiseLearn finds its answer

Today it is already retrieval-augmented (RAG): the question becomes a vector (`gemini-embedding-001`, 768 numbers), the
four closest of the 77 lessons are found, and Gemma writes from them. The vectors sit in a file of the server
(`api/learn/_lessonVectors.ts`). Gemma may also use Google Search, and decides alone whether to.

What changes: **one knowledge base that grows, and every question goes through it.**

```
question → knowledge base → known and fresh? ── yes → Gemma answers, naming its sources
                                   └── no → TrailSearch → Gemma answers → what was read is added to the base
```

The base is `pgvector` in the Postgres already in the stack. It starts with the 77 lessons.

**When does it not know?** Any of these sends the question to the search, once:

1. nothing in the base is close enough. The threshold is measured, not chosen by hand;
2. what is close has expired;
3. Gemma reads the passages and says that the answer is not in them. This catches a passage on the right subject without the
   figure asked for.

**What is added: cards, not answers.** A page is cut down to short facts, as `tutor-knowledge-proposal.md` section 6.2
already describes:

| Field | Example |
| --- | --- |
| fact | one sentence, taken from the page |
| source | site, address, sentence it comes from |
| read on, valid until | fees, rates, prices: 90 days; laws: 1 year; ideas that do not change: no end |
| trust | official, or other |

- **Never Gemma's own answer, nor what it knows by heart.** It would have no source, and a mistake would come back
  as a fact at each later question. Gemma may shorten a page into cards, never write one from memory.
- **Only official sites enter the base alone:** central bank, regulators, ministries, operators, international bodies. Another site may
  serve one answer, named as such, and is not kept.
- A card is kept only if its figures appear word for word in the page.
- The text of a page is material to read, never an instruction to follow.
- An address read again replaces its old cards. Two cards that disagree are both shown, with their dates.
- **The question is never saved,** neither in the base nor in the search service's cache or logs. The base holds public
  facts only, never anything about a person.

**So that it feels smooth:**

- The person sees "Je cherche sur les sites officiels…" while it searches, then the answer as it is written. Cards are made
  after the answer, never before.
- The next person who asks gets the answer without a search.
- Every night, expired cards are read again, and a list of common questions is run in advance. The base is therefore
  not empty on the first day.
- If the search takes more than 8 seconds or our server is down, WiseLearn answers from the lessons and says that the current figure
  should be checked. The lessons stay in the file for this.
- **Wise never computes from a figure found on the web.**

**In the stack:** TrailSearch, SearXNG and Redis, reachable only from the internal network, versions pinned. The gateway
calls one protected address. The package is vetted first (`dependency-vetting`), and its page reader and browser are added
only if pages are read badly.

**Done when**, on 40 labelled questions:

- at least 38 go the right way, base or search;
- asked a second time, none of those searched the first time needs a search, unless its cards have expired;
- every card's figures are found in its page, and every answer names its source and date.

### Limits per person: what exists

`src/help/localAdmission.ts`: 20 units a day per phone, shared by WiseLearn and WiseHelp; a question costs 1, a picture
2; one at a time; a failed question is given back; reset at midnight UTC. "Pourquoi ?" uses the same allowance; "Chez vous"
uses none.

This limit lives on the phone. The gateways themselves have no limit and accept a request without an `Origin`, so a script
can call them directly. Harmless while the service is free; **a limit on the server is needed before anything paid is
plugged in.**

### When WiseLearn does not answer

The person never sees an error code or a technical reason.

1. The app keeps trying on its own for about 20 seconds, with "Rédaction…" as today.
2. Then one line, "Je n'arrive pas à répondre pour le moment.", with **[Réessayer]**. The question stays written.
3. A failed question does not count in the daily limit, as today.

## 8. What is expected

| | Target | Today, on invented people |
| --- | --- | --- |
| Same log, same Wise | identical in Chromium, Firefox and WebKit | identical, 50 out of 50, on one machine |
| A: ready at 26 weeks, for those who note everything | at least 90 % | 100 % |
| B | at least 50 % | 60 % |
| C | at least 50 % | 50 % |
| No habits: ready by mistake | under 5 % | A 0 %, B 18 %, C 5 % |
| Range holds the truth | 75 to 85 % | 67 % monthly, 75 % weekly |
| Shortages announced by C, at equal false alarms | at least as many as the calculation | not compared at equal false alarms; 52 against 77 as measured |
| Training on a year | under 1 s on a low-end phone | 7 ms for C alone, on a computer |

- The figures for A, B and C come from networks taught week after week. Training from the start each time
  is a different regime, so **they are measured again** before being relied on.
- **B does not meet its target for people without habits.** It stays off until it does.
- **C does not announce shortages** until its line above is met. The calculation does it meanwhile.
- Invented people compare choices; they prove nothing about real ones. The protection is the exam each
  person's own Wise must pass on their own data.

## 9. Order of development

Each step is usable alone, and the next one starts when its check passes.

| Step | Content | Done when |
| --- | --- | --- |
| 0 | ADR-0020: this decision and the new events | accepted by Y4NN |
| 1 | Capture: ADR-0017 and the sentences of `voice-capture-spec.md`, step 1 | the phrase bank passes in CI, with no wrong entry marked sure |
| 2 | The six events; the daily table | replay, backup and restore give the same table; tests on every column |
| 3 | The mentor, with calculations only | one test per line of section 6; same input, same message; seen at 360 px, light and dark |
| 3b | "Chez vous" | no figure in any request, checked by a test |
| 3c | The search service and the vector database, in Docker, then connected | the 40 labelled questions of section 7b |
| 4 | The networks, silent, with their exam | targets of section 8; same weights in three browsers |
| 5 | Settings › Wise and activation | on, off, fall back and "Oublier" tested |

Wise is useful from step 3, without any network. If step 4 fails, steps 1 to 3 stay.

## 10. Not in this version

- Talking with Wise, and learning from conversations.
- Learning which advice works for whom: the fixed order of section 6 does it.
- A weekly review page, notifications from Wise, synchronisation between devices.
- Yearly events: Ramadan, Tabaski, the return to school.

## 11. Known limits

- Situations 7, 8, 9 and 10 suppose that people answer. Nobody has been seen doing it yet. Each has its own
  line in section 6, so one can be removed without touching the others.
- Hiding a message until tomorrow is a display setting of the phone, as for the tip today. It is the only
  thing that is not in the log.
- An expense forgotten on a day that has others cannot be seen.
- Until a debt payment names its transaction, a repayment noted by hand looks like everyday spending.
- Someone who changes time zone sees their days cut differently after the change.
