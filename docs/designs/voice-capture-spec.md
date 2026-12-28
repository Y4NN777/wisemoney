# Capture by voice: specification

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Reference |
| Status   | Proposed, to be accepted by Y4NN before any code |
| Owner    | Y4NN |
| Part of  | `intelligence-overview.md` |
| Rests on | ADR-0014 (on the device only), ADR-0017 (kind of movement), ADR-0018 (words of the person), the two voice plans in `docs/plans/` |

Wise learns from what is noted. A wrong entry teaches him something false, so capture comes first.

## The promise

No recogniser hears right every time, in a market, in every accent. What can be promised is this:

1. **There is always a way in.** On every phone, one of: microphone, keyboard microphone, typing.
2. **Nothing false is saved in silence.** The app shows what it understood; when it doubts, it asks.
3. **Correcting takes one tap,** and the app remembers the correction (ADR-0018).

## The three links

| Link | Today | Known fault |
| --- | --- | --- |
| Voice to text | the browser on the device, else the keyboard microphone; Whisper tiny built and off | Whisper tiny and base: 1 of 5 on synthetic French. Never tested with real voices |
| Text to entry | rules, 362 phrases in CI | trained on short lines ("Taxi 2000"), not on the way people talk |
| Entry to save | the understood line, then "Ajouter" | says "sure" when it is wrong |

### Text to entry, on 20 spoken sentences

Run on 2026-12-28 with perfect text, so the recogniser is not involved. **6 of 20 were wrong and marked sure:**

| Said | Read | Should be |
| --- | --- | --- |
| on m'a donné dix mille | expense | income |
| ma sœur m'a envoyé quinze mille | expense | income |
| j'ai mis mille cinq de carburant | 1 005 F | 1 500 F, asked |
| non, pas deux mille, trois mille pour le taxi | 5 000 F | 3 000 F |
| riz, sac de vingt-cinq kilos à dix-huit mille | 450 000 F | 18 000 F |
| j'ai retiré vingt mille | expense by default | a withdrawal (ADR-0017) |

The notes also keep the filler: "voilà j'ai fait un achat de au marché" instead of "marché".

## What is built

### Step 1. Understand spoken sentences

- Who gives and who receives: "m'a donné", "m'a envoyé", "j'ai donné".
- A correction inside the sentence: the last amount wins and the app asks.
- A weight or a size is not a quantity to multiply.
- "Mille cinq", "deux mille trois": two readings, one tap to choose.
- An amount ten times above the usual one for this note: asked.
- Fillers leave the note: "euh", "voilà", "j'ai fait un achat de", "ici".
- **Done when** 100 spoken sentences, written by people and not by the code's author, give at least 90 right, and
  **no wrong one is marked sure**.

### Step 2. Know what each phone can do

Settings › Voice already tests the phone with five phrases. The first tap on the microphone runs that choice, so
nobody has to find it. If nothing on the phone listens, the keyboard microphone is shown, not an error.
**Done when** the microphone leads to text or to a clear next move on Android Chrome, Samsung Internet, Safari and
the iPhone home-screen app.

### Step 3. Choose the engine with real voices

`docs/plans/2026-10-w3-voice-real-phone-test.md` is ready: three people, two phones, quiet and street. It has never
been run. The bar stays 24 of 30, median under 3 seconds.

One candidate is added: **Whisper small, taught on French**. Its card reports about 1 word in 10 wrong on
African-accented French, against 1 of 5 phrases for tiny in our test; the two figures do not measure the same thing.
It weighs several times more than tiny, so size and speed on a cheap phone decide. Vetting comes before any download.

### Step 4. Learn the person's words

ADR-0018, as written: corrections become rules the person can see and remove. No voice is kept.

## Limits

- The app cannot repair the phone's keyboard microphone, nor see its mistakes.
- Audio never leaves the phone through the app (ADR-0014), which excludes the most accurate cloud services.
- Mooré and Dioula are not covered.
