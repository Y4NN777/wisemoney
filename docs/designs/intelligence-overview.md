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
   person activates it.
3. **Knowing the person, Wise advises.** He sees a problem coming and proposes one concrete thing to do.
4. **When the person wants to understand, WiseLearn explains.** Wise knows the person, WiseLearn knows finance. They meet on the
   phone's screen.
5. **To explain rightly, WiseLearn reads our knowledge base,** made from sources we chose. It grows when an answer is missing.
6. **The VPS runs what cannot live on the phone:** the knowledge base and its search, then the edge and synchronisation.

## One document per part

Each part is designed, built and tested alone. This page says only how they connect.

| Part | Document | Receives | Gives | Needs first |
| --- | --- | --- | --- | --- |
| 1. Capture | `voice-capture-spec.md` | a voice or a line | a right entry in the log | nothing |
| 2. Learning | `wise-learning-spec.md` | the log | estimates | 1 |
| 3. Advice | `wise-advice-spec.md` | estimates | one message | the calculations of 2 |
| 4. Link with WiseLearn | `wiselearn-link-spec.md` | a message, an answer | both on one screen | 3 |
| 5. Knowledge base | `knowledge-base-spec.md` | our list of sources | sourced facts | nothing, a separate project |
| 6. VPS, edge, synchronisation | not written | | | to define |

5 and 6 advance beside the others. Before any code of parts 2 and 3, ADR-0020 records their new events.

## Still to decide

- Which advice Wise gives (part 3).
- What synchronisation is for, and which database the edge uses: Postgres as today, or SQLite (part 6).

## Set aside

- Talking with Wise, and learning from conversations.
- An article about the model trained on the phone, after tests with real people.
