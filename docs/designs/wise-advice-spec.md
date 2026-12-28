# Wise advises: what the mentor says

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Reference |
| Status   | Proposed, to be accepted by Y4NN before any code |
| Owner    | Y4NN |
| Part of  | `intelligence-overview.md` |
| Rests on | SRS FR-AI-03/04/05/06, `ui/Home/homeNudge.ts`, the limits of `src/coach/` |

This part chooses one message and shows it. It learns nothing: it reads the estimates of `wise-learning-spec.md`.

**In:** the estimates and the current state of the money. **Out:** one message at a time, or none.

## Decided by Y4NN

- Wise is a mentor and financial adviser who respects privacy.
- An advice is concrete and has figures.
- His name is Wise.

## To decide with Y4NN

1. **Which advice he gives in each situation.** The list is empty today.
2. The ten situations below. They are a proposal, and each can be removed alone.

## What already exists

| Already decided or built | Where | What becomes of it |
| --- | --- | --- |
| Concrete recommended actions, budget adjustments | SRS FR-AI-03 | "What he advises", below |
| Risks: overspending, budget running out, shortfall | FR-AI-04, `DashboardAlert` in `analytics/dashboard.ts` | situations 3 and 4; the same subject is never shown twice |
| Monthly summary | FR-AI-02 | not in this version |
| One message chosen by priority | `ui/Home/homeNudge.ts` | extended, not replaced |
| When not to bother someone | `src/coach/`: one per session, two a week, 14 days of silence after three refusals | same limits for situations 7 to 10; the coach explains the app, Wise the money, and they never speak together |
| Daily push without financial data | ADR-0016, proposed | not used by Wise in this version |

## The situations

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

## What he says

| Situation | French | English | Taps |
| --- | --- | --- | --- |
| 3 | À ce rythme, il manquera environ {amount} avant le {date}. | At this pace, you will be about {amount} short before {date}. | the advice’s button · Pourquoi ? |
| 4 | Budget {name} : dépassé vers le {date}. | {name} budget: over by {date}. | the advice’s button · Pourquoi ? |
| 5, for 3 | Vous avez tenu jusqu’au {date}. | You made it to {date}. | – |
| 5, for 4 | Vous avez tenu votre budget {name}. | You kept to your {name} budget. | – |
| 6 | Votre argent est arrivé. | Your money has arrived. | Mettre de côté · Pas cette fois |
| 7 | {category} : {amount} cette semaine. D’habitude, {low} à {high}. | {category}: {amount} this week. Usually {low} to {high}. | C’est normal · Exceptionnel |
| 8 | Rien dépensé {day} ? | Nothing spent {day}? | Rien dépensé · Noter |
| 9 | {category} : d’habitude tous les {n} jours. La dernière fois, il y a {m} jours. | {category}: usually every {n} days. Last time, {m} days ago. | Noter |
| 10 | Comme d’habitude ? {note}, {amount} | The usual? {note}, {amount} | Noter · Autre chose |

## What he advises

An advice is concrete: it says what to do, with a figure computed on the phone, and one tap does it. A sentence alone is not
an advice. The rule behind it comes from a lesson.

**Which advice goes with which situation is not decided yet.** It is settled with Y4NN before any code.

| Situation | Lesson behind the rule | Check |
| --- | --- | --- |
| 3 | `essential-and-non-essential` | the balance never fell below zero before the horizon |
| 4 | `stick-to-your-budget` | spending at the end of the month within the limit |
| 6, regular income | `pay-yourself-first` | a goal contribution within 3 days |
| 6, irregular income, above the average month | `irregular-income` | a goal contribution within 14 days |

- **Nothing changes before the tap**, and every tap can be undone.
- He never suggests borrowing.
- **Repetition.** The same situation on the same subject speaks once per budget month or pay period.
- **Declined** ("Pas cette fois"): silent on this situation for 14 days.
- **Accepted, then failed:** no reproach; next time he proposes something else, or states the fact alone.
- "It went better" says what happened. It does not claim that the advice caused it.
- He never says what to invest in, which loan to take or what to buy.

## Rules he always follows

1. Fixed rules decide. A network never chooses what is said.
2. Nothing leaves the phone.
3. He never acts alone: he saves nothing and moves no money without a tap.
4. The coach explains the app, Wise the money. They never speak together.

## Events added to the log

| Event | Payload | Written when |
| --- | --- | --- |
| `advice_shown` | `{ situation, subjectId, adviceId, until }` | once per advice, not at each display |
| `advice_answered` | `{ adviceEventId, answer: "accepted" \| "declined" }` | a tap |

An expense saved from Wise's offer carries the tag `offered`, so that the learning does not grade his own answer.

## Where it appears

| Place | What |
| --- | --- |
| Home, under the balance | the message, one at a time, with his head |
| Home, chart | the forecast to the horizon, middle and range |
| Plan, a budget | "dépassé vers le {date}", without the mascot |
**His name is Wise**, on every screen and in the help. The landing page and one help topic still say "le lièvre"; the setup introduces
him by name. Activity, Plan and Settings stay without the mascot. The balance forecast is hidden under 28 known days.

## Order

| Step | Content | Done when |
| --- | --- | --- |
| 1 | The list of advice | accepted by Y4NN |
| 2 | The messages, from the calculations only | one test per situation; same input, same message; seen at 360 px, light and dark |

## Not in this version

- Talking with Wise, and learning from conversations.
- Learning which advice works for whom.
- A weekly review page, and notifications from Wise.
- Simulating a purchase (FR-AI-07, after the MVP).

## Limits

- Several situations suppose that people answer. Nobody has been seen doing it yet.
- Hiding a message until tomorrow is a display setting of the phone, as for the tip today. It is not in the log.
