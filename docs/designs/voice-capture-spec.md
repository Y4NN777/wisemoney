# Capture by voice: specification

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Reference |
| Status   | Design accepted by Y4NN on 2026-12-28. Speed on a cheap phone is to be measured before any other work |
| Owner    | Y4NN |
| Part of  | `intelligence-overview.md` |
| Rests on | ADR-0014 (on the device only), ADR-0017 (kind of movement), ADR-0018 (words of the person) |

**In:** a voice or a typed line. **Out:** the fields of an entry, filled when they are sure, empty otherwise.

## Decided by Y4NN

- Voice must work, with very few errors.
- It is a transcription, from which the essential is taken, and what can be filled is filled.
- The models are made in a separate project, WiseMoney Intelligence (working name).

```
voice → transcription → the essential → check of the amount → fields → the person taps "Ajouter"
```

## 1. Transcription: a model that knows our accents

Whisper small, taught on French as it is spoken here, running on the phone.

- **Why it should work.** Researchers in Togo taught the same model on 8 hours of French spoken in Togo: word errors went from about
  50 % to 10 %. Their test set is not described, so this encourages and does not prove.
  (https://aclanthology.org/2026.africanlp-main.28)
- **To learn from:** the African Accented French corpus, about 22 hours from Cameroon, Chad, Congo, Gabon and Niger, Apache 2.0
  (https://www.openslr.org/57/), then our own recordings from Burkina Faso, which it lacks.
- **Size:** about 250 MB, downloaded once, only if the person wants it.
- **Without it,** the keyboard microphone and typing stay. Both go through steps 2 and 3 as well.

## 2. The essential: a small model instead of rules

It marks, in the sentence, the amount, the thing, the person, and whether money comes in, goes out or moves. The kinds are those of
ADR-0017.

- It learns from many sentences, badly transcribed ones included. A mistake on "voilà" or "euh" then costs nothing.
- Today's rules (`capture/quickEntry.ts`) stay until the model does better on the same test.
- The corrections of the person are kept on the phone (ADR-0018).

## 3. The amount is checked twice

The model finds it, and a fixed calculation reads it. If they agree, the field is filled. If not, it stays empty and the
person completes it. The same rule holds for each field: **when in doubt, empty.**

## How it is judged

On real recordings of real people, whose voices were never used to teach the models: quiet and noisy, several ages and accents.

| Measure | Target |
| --- | --- |
| Wrong amount filled without warning | close to zero; the exact limit is set with the first recordings |
| Fields filled rightly | set with the first recordings |
| Time after the end of the sentence | 3 seconds at most, as in ADR-0014 |

## Order

| Step | Content | Done when |
| --- | --- | --- |
| 1 | Whisper small, as published, on a cheap phone and on an iPhone | time and memory measured; if too slow, this design is discussed again |
| 2 | Recordings from volunteers in Burkina Faso, with their written consent | a set to teach and a separate set to judge, no speaker in both |
| 3 | The two models | the targets above, on the judging set |
| 4 | In the app, in place of Whisper tiny and the rules | the same recordings give the same result in the app |

ADR-0014 names Whisper tiny and a test of five phrases: it is amended before step 4.

## Limits

- The voice never leaves the phone. A larger model on our server would transcribe better, and is set aside for this reason.
- Recordings of volunteers are personal data: never in a public repository, and erased when the person asks.
- Mooré and Dioula are not covered.
