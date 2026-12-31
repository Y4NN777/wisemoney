# WiseMoney's intelligence: how the parts fit

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Explanation |
| Status   | Story accepted by Y4NN on 2026-12-28 |
| Owner    | Y4NN |

WiseMoney helps people understand their money and decide better. Wise is the mentor who goes with them.

1. **It starts with what the person notes,** above all by voice. If the app understands wrongly, all that follows is wrong.
2. **From this, Wise learns,** on the phone, with seven data. Simple calculations answer first. When his model does better, the
   person activates it. It has not proven it yet, so the calculations stay.
3. **Knowing the person, Wise advises.** He sees a problem coming and proposes one concrete thing to do.
4. **When the person wants to understand, WiseLearn explains.** Wise knows the person, WiseLearn knows finance. They meet on the
   phone's screen.
5. **To explain rightly, WiseLearn reads our knowledge base,** made from sources we chose. It grows when an answer is missing.
6. **The VPS runs what cannot live on the phone:** the knowledge base and its search, then the edge and synchronisation.

## One document per part

Each part is designed, built and tested alone. This page says only how they connect.

| Part | Document | Receives | Gives | Needs first |
| --- | --- | --- | --- | --- |
| 1. Capture | `voice-capture-spec.md` | a voice or a line | the fields of an entry | its two models |
| 2. Learning | `wise-learning-spec.md` | the log | estimates | 1 |
| 3. Advice | `wise-advice-spec.md` | estimates | one message | the calculations of 2 |
| 4. Link with WiseLearn | `wiselearn-link-spec.md` | a message, an answer | both on one screen | 3 |
| 5. Knowledge base | [`spec.md`](https://github.com/Y4NN777/wise-intelligence/blob/main/docs/knowledge-base/spec.md), in wise-intelligence | our list of sources | sourced facts | nothing, a separate project |
| 6. VPS, edge, synchronisation | not written | | | to define |

5 and 6 advance beside the others. Before any code of parts 2 and 3, ADR-0020 records their new events.

## Two projects

| Project | What it holds | What it gives the other |
| --- | --- | --- |
| **WiseMoney** | the app, and all that runs on the phone | no user data is kept there or used to teach. Once the knowledge base is connected, a question typed in WiseLearn passes through it, unsaved |
| [**wise-intelligence**](https://github.com/Y4NN777/wise-intelligence) | notebooks, training data, the voice, extraction and category models, the tests on invented people, the knowledge base | finished models with their measures, and an address to search the base |

Decided by Y4NN on 2026-12-28; the category and forecast tools moved there on 2026-12-31. Wise's own training stays in WiseMoney: it
happens on each person's phone. The specifications of what the app does stay here.

## Still to decide

- wise-intelligence, public since 2026-12-31: its licence.
- Which advice Wise gives (part 3).
- What synchronisation is for, and which database the edge uses: Postgres as today, or SQLite (part 6).

## Set aside

- Talking with Wise, and learning from conversations.
- An article about the model trained on the phone, after tests with real people.
