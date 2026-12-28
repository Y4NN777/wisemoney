# @wisemoney/web

Reference · 2026-12-27 · For people who write code here.

React 18 + TypeScript PWA. All domain logic lives in this package; the Go edge (`services/edge`) only
signs users in and relays AI calls, and is not deployed. Live at https://wisemoney.y7labs.studio/ (Vercel).

## Commands

Node 20 (`.nvmrc`), pnpm 9 or later. Run from the repository root.

```sh
pnpm install
pnpm dev                                    # http://localhost:5173, no service worker
pnpm typecheck && pnpm lint && pnpm test
pnpm build
pnpm --filter @wisemoney/web preview        # serves dist/ on port 4173
pnpm --filter @wisemoney/web test:pwa       # a full session in a browser, needs the preview
pnpm --filter @wisemoney/web test:webauthn  # device unlock with a virtual authenticator, needs the preview
pnpm --filter @wisemoney/web test:update    # one version replacing another; serves dist/ itself
```

## Where things live

The interface is at the top, the core at the bottom. The core never imports a screen, a shared component or a
route, and shared components never import a screen: `eslint.config.js` refuses it.

| Folder in `src/` | What it holds |
|---|---|
| `routes/` | One small file per URL. `_vault.tsx` wraps every page that needs the open space |
| `ui/<Screen>/` | One folder per screen, named after what the user sees: Home, Account, Activity, Plan, CaptureSheet, KeyUnlock, FirstSession, Learn, Help, Settings… `VaultShell` is the header and the bottom bar |
| `components/` | Pieces shared by several screens; `components/ui/` holds the primitives (button, dialog, field) |
| `mascot/` | The hare: drawing, movement, scenes |
| `hooks/` `lib/` `theme/` | React hooks, small helpers, light and dark |
| `coach/` `reminders/` `calendar/` | Tips, due-date reminders, calendar files; all computed on the device |
| `capture/` `voice/` | Reads one line into a movement; turns speech into that line |
| `help/` `literacy/` | WiseHelp and WiseLearn: what they know and the client that asks the server |
| `pillars/state/` | Every write to the money data, one file per subject |
| `pillars/intelligence/` `pillars/literacy/` | The only doors to AI for the interface |
| `ai/` `consent/` `edge/` `auth/` | Builds and sends an AI request; decides what may leave; the Go edge client and its session |
| `vault/` `firstSession/` | Create, open, erase the space; the « Pour commencer » steps |
| `domain/` | The event journal, its replay into balances and budgets, currencies |
| `exportImport/` | Backup, restore, CSV, closing a period |
| `crypto/` `db/` `money/` | Keys and encryption; the Dexie schema; integer money and its display |
| `pwa/` `sw.ts` `releases/` | Updates, install, the service worker, release notes |

Beside `src/`: `api/` (Vercel functions), `content/literacy/` (the 77 lessons), `scripts/` (browser checks and
the quick-line test bank).

### Follow one movement

`ui/CaptureSheet` → `capture/quickEntry.ts` reads the line → `pillars/state/transactions.ts` checks and
records it → `domain/eventStore.ts` encrypts and appends the event → `domain/financialState.ts` replays
the journal → `hooks/useFinancialState.ts` → `ui/Home`.

## Conventions

- **Names.** A folder is named after the screen or the subject, in the words of the app. A component file has
  the name of its component; other files are camelCase nouns or verbs. Its test sits next to it.
- **Imports.** `./` inside a folder, `@/…` as soon as you leave it, with the extension. Files also loaded by
  `api/` (`help/context|corpus|surfaces`, `literacy/corpus*|sources|path`) use `.js`, which Vercel requires.
- **Comments** say why, or name the rule (`INV-…`, `ADR-…`). No dates, names or history: git has them.
- **Never rename** storage keys, Dexie stores, event types, backup fields or feature ids: they are on people's
  phones.
- **Text** goes in `locales/fr.json` and `en.json` together. A screen that moves or changes its name changes its help topic
  in `help/corpus.ts` in the same commit.
- **Money** is an integer in minor units, everywhere (INV-MON-01). The journal only grows (INV-EVT-01).

## Server functions

| Path | Does | Needs |
|---|---|---|
| `api/help/messages` | WiseHelp: rebuilds trusted steps from `help/corpus.ts`, asks Gemma | `GEMINI_API_KEY` |
| `api/learn/messages` | WiseLearn: finds the closest lessons, asks Gemma, cites them ([contract](../../docs/api/learn.openapi.yaml)) | `LITERACY_GEMINI_API_KEY` |
| `api/push/test`, `api/push/key` | Delivery trial for ADR-0016: `test` answers 403 unless `PUSH_TEST_ENABLED=1`, `key` gives the public key | VAPID keys |

They store nothing and refuse any field outside their schema. The app never adds data from the space; what a
person types is sent to Google, and so is a picture they attach in WiseHelp. Without the
network or a key, WiseHelp falls back to the written steps; WiseLearn needs a connection. Options:
`HELP_GEMMA_MODEL`, `LITERACY_WEB_SEARCH=on`. A key never takes the `VITE_` prefix. A phone-side limit keeps
the free quota fair (`help/localAdmission.ts`, `VITE_HELP_DAILY_UNITS`, `VITE_HELP_LOCAL_CONCURRENCY`).

## Updates

The service worker downloads a new version in the background. `pwa/appUpdate.ts` decides what happens next:
installed at once when the space is closed and nothing was touched, offered with one tap when it is open,
silent while a passphrase is being typed. Installing locks the space (INV-KEY-03).

## Further

[Architecture](../../docs/ARCHITECTURE.md) · [What each AI layer sees](../../docs/INTELLIGENCE.md) ·
[Invariants](../../docs/CONTRACT.md) · [Decisions](../../docs/adr/README.md)
