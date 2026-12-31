# Voices to teach the French model

Reference · 2026-12-31

What exists to teach TinyASR the French spoken in West Africa. Read from the publishers' pages; nothing was downloaded or listened to.

## Usable

| Set | What it holds | Licence | Use |
| --- | --- | --- | --- |
| [African Accented French](https://www.openslr.org/57/) | about 22 h with transcripts: Cameroon, Chad, Congo, Gabon, Niger; 1.7 GiB | Apache 2.0 | teach, and a first test: its test part has 1,985 clips |
| [Common Voice 27, French](https://mozilladatacollective.com/datasets/cmu5kub4600pkmh078n7n5ogl) | 1,108 h validated, accent declared by the speaker | CC0 | the few African voices, and general French so that the model does not forget it |
| [West African Virtual Assistant](https://openslr.org/106/) | 10,083 short recordings, 49 speakers, in French, Maninka, Pular and Susu; 243 MiB | CC BY-SA 4.0 | small; the French part is to be counted, and share-alike to be judged for a published model |

In Common Voice 22, a [2026 study](https://aclanthology.org/2026.lrec-1.450.pdf) kept only 2.29 h labelled sub-Saharan. Version 27 was
not counted.

## To ask for

| Set | What it holds | Obstacle |
| --- | --- | --- |
| [Eyaa-Tom, Umbaji](https://huggingface.co/datasets/Umbaji/Eyaa-Tom) | Togolese languages and Togolese-accented French, finance among its subjects | CC BY-NC, full access on request |
| [PFC](https://www.projet-pfc.net/) | surveys of spoken French in many countries | no new account during its renovation; its West African part was not confirmed |
| Ouagadougou corpus, in the [inventory of oral corpora](https://shs.hal.science/halshs-01668212) | 8 recordings, 8 h, transcribed | access not stated |
| [Le français à Abidjan](https://cocoon.huma-num.fr/exist/crdo/meta/cocoon-dfa4add0-6a0c-4c62-a4ad-d06a0c4c622d) | 110 recordings of 1997, 2 h with ordinary spelling | page did not answer; terms to read |

## Not kept

- Spirelight (1,071 h): sold, machine transcripts, mostly Algeria, Madagascar, Morocco, Rwanda and Benin.
- Silencio: non-commercial sample of 32 clips.
- `GuyPatrick/Dataset_francais_ivoirien`: empty.
- CFPR: 5 sub-Saharan speakers out of 186.

## What is missing everywhere

- Voices from Burkina Faso, in a set that is open today.
- Sentences with amounts of money, mobile money and market words. This is what the app hears most.

Only our own recordings fill these two gaps.

## What teaching needs

- Linux, an NVIDIA card with CUDA, PyTorch, k2 and icefall. The scripts advise starting at 600 seconds of sound per batch, without
  stating the card's memory.
- Sound in mono at 16 kHz, with its exact text. General French is mixed in, so that the model does not forget it.
- No speaker is both in the teaching and the judging sets.
