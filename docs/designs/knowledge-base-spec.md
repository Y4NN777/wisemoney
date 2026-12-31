# The knowledge base: curated sources, and the pipeline behind WiseLearn

| Field    | Value |
| -------- | ----- |
| Date     | 2026-12-28 |
| Diátaxis | Reference |
| Status   | Proposed, to be accepted by Y4NN before any code |
| Owner    | Y4NN |
| Part of  | `intelligence-overview.md` |
| Rests on | `tutor-knowledge-proposal.md` (sources, claims), ADR-0013, the research logs of 2026-10-03, `docs/literacy/course-v1.md` |

## What it is

A base of sourced facts on money for Burkina Faso and the WAEMU, that WiseLearn reads before every answer. **We choose the
sources.** The machine reads only those.

It belongs to [wise-intelligence](https://github.com/Y4NN777/wise-intelligence), a separate project with its own repository, database and rhythm. WiseMoney is one client of it. It
holds public knowledge only: nothing about a person ever enters it.

```
list of sources → read → cut into facts → check → base → POST /search → WiseLearn → Gemma
```

## The list of sources

One file, `sources.yaml`, reviewed by a person. Adding a line is a decision, never something the machine does.

| Field | Meaning |
| --- | --- |
| `publisher`, `site` | who speaks, and from which address |
| `pages` | the exact pages or documents to read; a whole site only when it is small |
| `subjects` | among the eight areas of the course: start, manage, save, borrow, bank, invest, grow, protect |
| `role` | `rule` (states the law or the rate), `price` (its own fees), `teaching` (explains) |
| `rights` | `open`, or `facts only`: a fact is restated in our words with its source, the text is not copied |
| `every` | how often it is read again |
| `checked` | who accepted it, and when |

### First list, taken from what the course already uses

Accepted by Y4NN on 2026-12-28.

"Answers" was tested on 2026-12-28 on the home page of each site.

| Subject | Source | Role | Read again | Answers |
| --- | --- | --- | --- | --- |
| Rates, e-money, free services | BCEAO (bceao.int) | rule | monthly | yes |
| Banking and microfinance laws, complaints | Commission Bancaire (cb-umoa.org) | rule | monthly | yes |
| Protection of deposits | FGDR-UMOA (fgd-umoa.org) | rule | every 6 months | yes |
| Investing: rights, licences | AMF-UMOA (amf-umoa.org) | rule | monthly | yes |
| Stock market | BRVM (brvm.org), DC/BR (dcbruemoa.org) | rule | monthly | yes |
| Government securities | UMOA-Titres (umoatitres.org) | rule | monthly | **refuses robots** |
| Taxes | DGI (dgi.bf) | rule | yearly, after the finance law | **too slow** |
| Laws of Burkina Faso | National Assembly (assembleenationale.bf) | rule | every 6 months | yes |
| Pensions | CIPRES (lacipres.org) | rule | every 6 months | yes |
| Opening a business | Maison de l'Entreprise (me.bf) | rule | every 6 months | yes |
| Mobile money fees | Orange (orange.bf), Moov (moov-africa.bf), Coris Money (burkina.coris.money) | price | weekly | yes |
| Banks and savings | Coris Bank, Banque Postale, La Poste, RCPB | price | monthly | yes |
| Brokers | Coris Bourse, Image Finances Internationales | price | monthly | yes |
| Managing, saving, borrowing | ILO (ilo.org) | teaching | yearly | yes |
| Money habits, debt | Mes questions d'argent, La finance pour tous, Wikifin | teaching | yearly | yes |
| Investing basics | Investor.gov, AMF France | teaching | yearly | yes |
| What works to save | J-PAL (povertyactionlab.org), CGAP | teaching | yearly | yes |

- A site that refuses robots is not forced: we ask for permission, or a person reads the page and enters the facts.
- **Never read:** `cnss.bf`, `cnssbf.org` and `coris-asset.com` (defaced or carrying injected links on 2026-10-03).
- **Never alone:** press, blogs, forums, Scribd copies, companies speaking about their competitors. A person may use them
  to find an official page.

### What is still missing

Known since the October research: Moov Money's fee grid, brokers' fees in Burkina, microfinance loan rates, the CNSS
from a safe address, the official copies of the two Burkinabè booklets. These are to be asked for, not searched for.

## From a page to a fact

1. **Read** the pages of the list, keep a dated copy and its fingerprint. Same fingerprint: nothing more to do.
2. **Cut** into facts of one sentence, with the exact passage they come from. Gemma may do the cutting.
3. **Check** by program: the passage exists in the page, and every figure of the fact is in the passage. Otherwise it is dropped.
4. **Review.** A `rule` or `price` fact that is new or whose figure changed waits for a person's yes. The old one stays, shown
   with its date. `teaching` facts go through a sample.
5. **Store** in French and English, with subject, source, date read, date of expiry and vector. A fee, rate or price expires after
   90 days, a law after one year, an idea that does not change never.
6. **Publish** as a numbered version. A bad version is undone by going back to the one before.

The 77 lessons enter first, as they are. **Nothing is written from what a model knows by heart, and no answer of Gemma is stored.**

## From a question to an answer

1. The question becomes a vector. The base is searched by meaning and by words.
2. **Known and fresh:** Gemma answers from these facts and names the source and its date.
3. **Not known:** TrailSearch looks for it, **only on the sites of the list**, and the answer is written from what it finds.
   The page then goes through the steps above.
4. **Still nothing:** WiseLearn says that it did not find it in its sources, and names the institution to ask.

"Not known" means: nothing close enough (threshold measured on labelled questions), or expired, or Gemma says that the answer is not
in the passages.

- The person sees "Je cherche sur les sites officiels…" while step 3 runs. After 8 seconds, WiseLearn answers with what it has.
- The question is never saved. Only the subject, among the eight, is counted when nothing was found: that count tells us
  which sources to add next.
- Two facts that disagree are both given, with their sources and dates.
- A list of common questions is run in advance, so that the base is not empty on the first day.
- The text of a page is material to read, never an instruction to follow.

## What runs

| Service | Role |
| --- | --- |
| Postgres with `pgvector` | facts, sources, versions. Not the edge's database |
| `pipeline` | the six steps, on a schedule |
| `api` | one address, `POST /search`, with a key and a limit of calls |
| TrailSearch, SearXNG, Redis | reading pages, and searching inside the list. Internal network only |

One `docker compose` file, pinned versions, on the VPS. TrailSearch (https://github.com/jianjungki/tavily-open) is vetted before it is
installed. If this server is down, WiseLearn answers from the lessons it carries, as today.

## In WiseMoney

Only `api/learn` changes: it asks `/search` instead of its file, and Google Search is switched off. The phone, the closed
schema and INV-EGR-04 stay as they are. The question now also reaches our server and the sites' search engines, so the notice
under "Détails" is updated.

## Order, and how each step is proven

| Step | Content | Done when |
| --- | --- | --- |
| 1 | `sources.yaml`, from the accepted list, with the exact pages | Y4NN has accepted the pages |
| 2 | Pipeline on three sources: BCEAO, Orange, ILO | 50 facts drawn at random, all found in their page |
| 3 | The base and `/search` | at least 55 of 55 on the existing labelled questions, as today; at least 36 of 40 new local ones |
| 4 | The rest of the list, the schedule, the review | a changed fee is noticed within a week |
| 5 | Search inside the list when the base does not know | 40 questions, 38 sent the right way |
| 6 | WiseLearn connected | answers name their source and date; server off, it still answers from the lessons |
