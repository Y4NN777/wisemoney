# WiseMoney — Project State

> Seeded by `/mishkan-init`; refreshed as the implementation moves. This is the
> lean, dynamic project state artifact.
> It loads after the user-level harness identity and is injected last (after the
> cached static prefix) so sprint state stays at the end of context.

## Project

- **Name:** WiseMoney
- **What:** Local-first personal-finance PWA (mobile-first) on three equal pillars —
  Financial State (tracking), Financial Intelligence (multi-model AI guidance),
  Financial Literacy (conversational learning). Surfaces: Home,
  Activity, Plan, the add sheet, WiseLearn, Assistant.
- **Current hosting:** Web app is live at `https://wisemoney.y7labs.studio/`
  through Vercel. Go edge/Postgres are not deployed yet; use local Docker Compose
  for managed-mode edge development.
- **Stack:** React + TypeScript PWA (Vite · service worker · Dexie/IndexedDB · Web
  Crypto AES-GCM · client-side event-sourcing) — **all domain logic is client-side**.
  Thin **Go** managed edge (net/http+chi · golang-jwt · x/crypto/argon2) doing
  auth → rate-limit → AI provider routing/fallback → response normalization.
  **Postgres** (auth + rate-limit metadata only — never financial data). Docker
  Compose, pinned, distroless Go image. BYO-key mode bypasses the edge entirely.
- **Cognee namespace:** wisemoney
- **Initialised:** 2026-06-02

## Design artifacts (in `docs/`)

Training data, notebooks, models and the knowledge base live in a separate public project,
[wise-intelligence](https://github.com/Y4NN777/wise-intelligence); how the parts fit: `docs/designs/intelligence-overview.md`.

- `docs/PRD.md` — product requirements
- `docs/SRS.md` — software requirements (MVP cut; FR-AUTH; Gate-5 additions)
- `docs/CONTRACT.md` — invariants + guarantees (INV-EGR-03 mode-split amended)
- `docs/ARCHITECTURE.md` — system architecture
- `docs/THREAT_MODEL.md` — STRIDE security threat model
- `docs/diagrams/C4/` — C4 diagrams (Context / Container / Component; the last maps components to folders)
- `apps/web/README.md` — **where the code lives and its conventions; read it before adding a file**
- `docs/adr/` — architecture decision records (ADR-0001…0019)
- `docs/literacy/course-v1.md` — literacy course: 77 lessons and their sources; `evidence-v1.md`
  traces each claim; research logs in `docs/research/2026-10-03-*.md`
- `docs/api/learn.openapi.yaml` — literacy tutor gateway contract
- `docs/runbooks/` — operational runbooks (mixed: active local procedures +
  pre-production outlines)
- `docs/intake/intent-v0.1.md` — source intent + full decision log (locked + Gate-1…5)

## Current Phase

- **Phase:** Active MVP implementation
- **Milestone:** S0 specification baseline is complete; web and edge implementation
  are underway with CI correctness and dependency-security gates in place.
- **Mode:** execution

### Current Implementation Snapshot

- **Web app:** React 18 + TypeScript PWA. Three-tab IA (Home · Activity · Plan) with a
  raised add button (end of the bar on a phone, header on a computer) that opens an amount-first sheet; Settings in the header;
  Assistant reached from Settings and a Home card once a provider is usable. The header holds
  reminders, help (opens WiseHelp) and Settings. One folder per screen in `src/ui/`; shared pieces in `src/components/`;
  the core never imports the interface (eslint). Routes:
  `/`, `/month` (`?month=2026-11`), `/accounts/$accountId`, `/operations`, `/planning` (+ `/budgets`, `/goals`, `/planned-expenses`,
  `/recurring`, `/debts`), `/assistant`, `/learn`, `/settings`, `/help`, `/updates`, all app
  routes under the pathless `_vault` layout. Home is all the money, today; touching « dans 3 comptes » then an account
  opens that account's page, the arrows change only the month's part, and « Tout le mois » opens `/month` (graphs, categories, budgets, goals, what is coming). The hare (`src/mascot/`, named Wise) guides setup, says one thing at a time on Home and wears
  an outfit in WiseLearn and WiseHelp; it stays out of Activity, Plan and Settings. Local
  financial-state flows are event-sourced and covered by domain/pillar tests.
- **Forgotten passphrase:** replaced with device unlock or a recovery key, offered at setup and in
  Settings › Security; the master key never changes, only its wraps (ADR-0019).
- **Client data/security:** Dexie-backed local persistence, AES-GCM envelope
  helpers, passphrase key management with device unlock (WebAuthn PRF) enabled
  after setup from Settings › Security, sealed refresh-token session store, BYO-key
  settings, import/export, and consent/redaction modules. First run: landing →
  passphrase → « Pour commencer » on Home (`src/firstSession/`): accounts, first movement, first
  budget or "Later", each step read from the data and doable in any order. The landing page loads
  without the vault, storage or app code; one locale per visit.
- **Literacy:** `/learn` ("WiseLearn"; the in-app help is "WiseHelp") is a conversation with a tutor on Gemma through
  `api/learn` (closed schema, zero vault egress, own consent, optional web search). The 77 bilingual
  lessons (`apps/web/content/literacy/`, built by `tools/literacy/assemble.py`, written only from cited
  sources) are its knowledge base on the server, retrieved by `gemini-embedding-001` vectors
  (`tools/literacy/embed.mjs`, measured on 55 labelled questions in `api/learn/_retrievalEval.ts`); keyword
  search is the fallback. No lessons on the phone: the tutor needs a connection.
- **AI orchestration:** Two routes in `src/ai/orchestration.ts`: the user's own key (direct to the provider, full
  context only with per-feature consent) and the managed edge (redacted aggregates only, not deployed). The first is the
  only one available today, so most users never see insights. Map of every intelligence layer: `docs/INTELLIGENCE.md`.
- **Capture:** one quick line (typed or dictated) is read on the device by a rule-based reader
  (362-phrase bank in CI); category comes from the user's own history. Voice engines A (browser
  on-device) and B (keyboard microphone) are tested in Settings › Voice; the Whisper voice pack (C)
  is built but switched off (`PACK_OFFERED = false`) until the real-phone test
  (`docs/plans/2026-10-w3-voice-real-phone-test.md`). The category model (ADR-0015) is designed, not built.
- **Edge:** Go 1.26.12 service with auth register/login/refresh, Argon2id PHC
  password hashing, HS256 JWTs, refresh-token rotation/reuse detection, aggregate-only
  payload cap, middleware, provider router, and Postgres migrations.
- **PWA/UI:** Updates download in the background; installed at once while the space is closed and untouched, offered with one tap (« Mettre à jour ») when it is open, never over a passphrase being typed
  (`src/pwa/appUpdate.ts`, checked by `pnpm --filter @wisemoney/web test:update`).
- **CI:** `.github/workflows/verify.yml` runs web typecheck/lint/test and edge
  build/vet/test. `.github/workflows/security-scan.yml` runs pinned osv-scanner
  manifest scans; its binary scan activates when a compiled `dist/edge` artifact is
  present in that workflow.
- **Hosting:** Web is live at `https://wisemoney.y7labs.studio/` on Vercel.
  Edge/Postgres deployment is pending; current managed-mode backend operation is
  local/dev Docker Compose only.

### Recently Closed

- 1.6.0, « Wise a plus à vous dire » (2026-12-28): 231 tips from the lessons (`src/literacy/tips.fr.json`, `tips.en.json`), a new one at
  each opening and "Another" on demand; money due still speaks first (Y4NN's choice).
- 1.5.0, « Votre argent en un coup d’œil » (2026-12-28): Home as one sentence, a page per account and per month, past months
  counted by the day things happened, the history decrypted once per session (`src/domain/openedEvents.ts`).
- 1.4.0, « Un nouveau visage » (2026-12-27): new look, step-by-step setup, recovery key, updates that install when the space is
  closed; then a code pass (one folder per screen, one file per subject, layer rules) and a documentation pass.
- S0 design baseline and ADRs through ADR-0012.
- Dependency audit baseline and GitHub Actions security scan.
- Client crypto foundation and auth-session module.
- Edge auth completion and consent gate on `/v1/ai/proxy`.
- Managed AI orchestration path with redacted downgrade safety.
- Changelog and documentation freshness pass for stale S0/workflow language.
- UX simplification Phases 0–4 (2026-09-24, local commits on `main`): navigation
  unification, instant capture sheet, one-step onboarding, three-tab IA, Home first
  viewport, Plan sections, radius scale, vocabulary sweep, import-boundary lint
  (`docs/plans/ux-simplification-implementation.md`).
- Required first session with a locale-guessed currency step, help panel rework
  (2026-09-26, `docs/plans/first-session-wisebot-literacy.md` Tracks 1–2).
- UX audit 2026-10, blocks A and B (2026-10-05, `docs/designs/ux-audit-2026-10.md`): landing
  download 375 → 169 KB, first run 20 → 11 taps, coach tip bound to its page, balance as the
  Home hero, one money format, one focus ring, AA field borders, help topics rewritten.
  Block C the same day: three header controls with WiseHelp behind the help button, Settings as
  a list with one screen per section (`?panel=<id>`), titles on the page, Plan as one list,
  edit and delete from Activity, restore link on the landing page, lessons in a sheet and
  linked from Plan (`/learn?unit=<id>`).

### Tracked Follow-Ups

- Wire CI binary scan to a real compiled edge artifact or keep running the local
  binary scan before release.
- Choose and deploy the Go edge/Postgres hosting target, then point Vercel
  `VITE_EDGE_BASE_URL` at the deployed edge.
- Add production CORS/security headers and PWA CSP before staging/production.
- Rate-limit `/v1/auth/refresh` (register and login already are) and build password reset before login is exposed
  to real users; make the provider order configurable (FR-AIORCH-03).
- Replace ad hoc logging with structured logging before production.
- Add Postgres-backed integration tests for edge handlers.
- Quick line: read the kind of movement (transfer, goal, debt) and ask when unsure — ADR-0017
  (found 2026-11-01: transfers and deposits are saved as expenses). Then the personal learning window,
  ADR-0018. Voice test automation plan: `docs/plans/2026-11-voice-test-automation.md`.
- Decide the voice pack on real phones (`docs/plans/2026-10-w3-voice-real-phone-test.md`); build the
  category model once its dataset exists; give guidance a first layer that needs no key.
- Server functions run on Node 20 (root `engines`), which is past end of life; move to a
  current LTS as its own change. Add a post-deploy probe of `/api/help` and `/api/learn`.
- Literacy course v1: local expert review (Y4NN, 2026-10-08: no "not yet reviewed" line in the app); get the
  two Burkinabè booklets from their official publishers; ask brokers for fee grids.
- Landing page pass ("premium" look) — Phase 5 of the UX plan, design proposal first.
- After the UX audit: a test with five real users and a run on a real low-end Android phone;
  currency listbox keyboard model; chart text alternative (its data points are the only
  targets left under 44 px).

### Blockers

- None blocking development. (T-S0-02 verified + strategy decided (ADR-0011); residual
  *launch*-gate is now only managed full-egress, which is deferred — so not blocking MVP.)

### Open flags

- **[Security — accepted residual]** Full-egress sends raw financial PII to third-party
  AI providers; provider-side retention is irreducibly outside user control once it
  egresses. Mitigated by per-feature consent + redacted-default + disclosure; residual
  accepted by design. (THREAT_MODEL headline; ADR-0001.)
- **[Security]** Consent state lives in localStorage (unencrypted, user-clearable);
  egress enforcement must be server-boundary in managed mode (structural payload cap,
  FR-AUTH-06) and is client-side/user-as-principal in
  BYO-key mode (INV-EGR-03 amended). (ADR-0008.)
- **[Security — data model residual]** IndexedDB plaintext index keys (timestamps,
  event types, entity-ref counts, period structure) leak *activity timing and volume*
  to an adversary with device read access — never amounts or merchant detail. Accepted
  trade-off for offline-first queryability; fold into THREAT_MODEL on next revision.
- **[Product]** Personas: Overwhelmed Tracker is the sole MVP primary; the other two
  are secondary/future and remain unvalidated.
- **[Scope]** Multi-currency, multi-provider, encrypted export, and a multi-tenant
  hosted proxy are all in MVP — heavier than a minimal build; chosen deliberately.

---

*Updated at implementation milestones. Historical S0 task detail lives in git history
and the dated design artifacts.*
