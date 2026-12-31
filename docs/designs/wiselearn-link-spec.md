# Wise and WiseLearn: how they work together

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Reference |
| Status   | Proposed, to be accepted by Y4NN before any code |
| Owner    | Y4NN |
| Part of  | `intelligence-overview.md` |
| Rests on | ADR-0013, INV-EGR-04, `src/literacy/tips.ts`, `src/help/localAdmission.ts` |

This part joins two that exist without each other: Wise, who knows the person, and WiseLearn, who knows finance.

**In:** a message from Wise, an answer from WiseLearn. **Out:** both on the same screen, on the phone.

## Decided by Y4NN

- The two communicate, so that it is real mentorship.
- Privacy holds: the person's data stays on the phone.
- When WiseLearn does not answer, nothing technical is told.

## What already exists

| Already decided or built | Where | What becomes of it |
| --- | --- | --- |
| Answers that use the person's own data | FR-LRN-02, own key only (ADR-0013, point 3) | "Chez vous", computed on the phone, for everyone. The Assistant keeps the own-key path |
| A lesson at the right moment | FR-LRN-03, `literacy/tips.ts` | "Pourquoi ?" on a situation |
| Learner progress kept on the phone | FR-LRN-04, after the MVP; `tutor-knowledge-proposal.md` section 11 | only the lessons seen |

## How they meet

WiseLearn knows finance and is remote. Wise knows the person and is local. **They meet on the screen, never on the
server.** INV-EGR-04 and the closed schema of `api/learn` do not change.

1. "Pourquoi ?" opens WiseLearn with a general question already typed, one per situation, written in advance. The
   person sends it. This is how the tip of the day works already.
2. The answer comes back with the lessons it used (`meta.lessons[].id`, sent today).
3. Under the answer, the phone adds a block **"Chez vous"**: Wise's advice for the lesson that matches, with its
   button. It is marked "Calculé sur votre téléphone, jamais envoyé", is not part of the conversation, and is never
   put in `history`.
4. The tap goes to the log. Wise checks later.

- First version: the four lessons named in `wise-advice-spec.md`. An answer without one of them has no block.
- The person may type a figure themselves; it then goes with the question, as the consent notice says.
- Google receives the question, so it can guess the subject.

Where WiseLearn finds its facts is another part: the [knowledge base](https://github.com/Y4NN777/wise-intelligence/blob/main/docs/knowledge-base/spec.md), in wise-intelligence.

## Limits per person: what exists

`src/help/localAdmission.ts`: 20 units a day per phone, shared by WiseLearn and WiseHelp; a question costs 1, a picture
2; one at a time; a failed question is given back; reset at midnight UTC. "Pourquoi ?" uses the same allowance; "Chez vous"
uses none.

This limit lives on the phone. The gateways themselves have no limit and accept a request without an `Origin`, so a script
can call them directly. Harmless while the service is free; **a limit on the server is needed before anything paid is
plugged in.**

## When WiseLearn does not answer

The person never sees an error code or a technical reason.

1. The app keeps trying on its own for about 20 seconds, with "Rédaction…" as today.
2. Then one line, "Je n'arrive pas à répondre pour le moment.", with **[Réessayer]**. The question stays written.
3. A failed question does not count in the daily limit, as today.

## Order

| Step | Content | Done when |
| --- | --- | --- |
| 1 | What is shown when WiseLearn does not answer | server cut in a test: silent retries, then one line, question kept |
| 2 | A limit on the server | a script that calls it directly is stopped |
| 3 | "Pourquoi ?" and "Chez vous" | no figure in any request, checked by a test |

Steps 1 and 2 need nothing else. Step 3 needs the list of advice.
