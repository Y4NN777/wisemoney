# Architecture Decision Records — WiseMoney

| Field      | Value                                          |
| ---------- | ---------------------------------------------- |
| Owner      | Project maintainers                            |
| Format     | MADR-style (lightweight)                        |
| Started    | 2026-06-02 (Sprint S0, `/mishkan-init`)        |
| Source     | `docs/intake/intent-v0.1.md` + spec set        |

> An Architecture Decision Record (ADR) captures a single consequential decision,
> the context that forced it, the decision itself, and its consequences. ADRs are
> immutable once Accepted: a later decision that changes course is a **new** ADR
> that supersedes the old one (the old one is marked Superseded, never edited away).

---

## Format

Each ADR follows this structure:

- **Title** — `ADR-NNNN: <short imperative statement of the decision>`.
- **Status** — `Proposed` · `Accepted` · `Superseded by ADR-MMMM` · `Deprecated`.
- **Date** — the date the decision was taken.
- **Context** — the forces at play: the problem, constraints, and what made a
  decision necessary. Sourced, not invented.
- **Decision** — what was decided, stated plainly.
- **Consequences** — what becomes true as a result, good and bad; what it binds
  downstream; residual risks accepted.
- **Alternatives considered** — the options weighed and why they were not chosen.

ADRs cite their source decision (intake decision number / Gate) and the binding
invariant(s) or document section they map to. No rationale is asserted beyond what
the decisions and specs actually state.

---

## Index

| ADR | Title | Status | Source |
| --- | ----- | ------ | ------ |
| [ADR-0001](./0001-privacy-posture-full-egress-user-consented.md) | Full-egress, user-consented privacy posture with redacted-egress default | Accepted | Locked 1, Gate-1 6 |
| [ADR-0002](./0002-dual-ai-key-modes.md) | Both AI key modes: managed proxy and bring-your-own-key | Accepted | Locked 2 |
| [ADR-0003](./0003-single-device-local-only-persistence.md) | Single-device, local-only persistence; sync deferred Post-MVP | Accepted | Locked 3 |
| [ADR-0004](./0004-managed-proxy-multitenant-jwt-auth.md) | Multi-tenant hosted managed proxy with self-managed email/password JWT auth | Accepted | Gate-2 8, Gate-3 13 |
| [ADR-0005](./0005-go-backend-edge.md) | Go for the backend edge (deviation from FastAPI baseline; client-heavy logic) | Accepted | Gate-4 16, 17 |
| [ADR-0006](./0006-react-ts-pwa-hybrid-key-management.md) | React + TS PWA frontend with hybrid passphrase + WebAuthn key management | Accepted | Gate-4 18, 19 |
| [ADR-0007](./0007-multi-currency-from-mvp.md) | Multi-currency from MVP (integer minor units + ISO-4217; cached user-editable FX) | Accepted | Gate-3 14 |
| [ADR-0008](./0008-egress-enforcement-mode-split.md) | Egress-enforcement mode-split and the INV-EGR-03 amendment | Accepted | Gate-5 23, 24, 25 |
| [ADR-0009](./0009-optional-encrypted-export.md) | Optional encrypted export in MVP; balanced passphrase policy | Accepted | Gate-5 26, 27 |
| [ADR-0010](./0010-dependency-security-baseline-and-scanning-policy.md) | Dependency security baseline and scanning policy | Accepted | `/dep-audit` 2026-06-05 |
| [ADR-0011](./0011-mvp-ai-provider-strategy-managed-redacted-byo-key-full-egress.md) | MVP AI provider strategy — managed redacted-only via free models; full-egress BYO-key only; NVIDIA hosted dropped | Accepted | T-S0-02; ARCHITECTURE §9a/§9b; THREAT_MODEL §2.1, §7; 2026-06-05 |
| [ADR-0012](./0012-client-auth-session-and-token-storage.md) | Client auth session and token storage | Accepted | SRS OQ-06; CONTRACT INV-AUTH-06/07; THREAT_MODEL §2.4, §6; 2026-06-05 |
| [ADR-0013](./0013-literacy-tutor-gateway-on-gemma.md) | Literacy tutor on a dedicated Gemma gateway with zero vault egress | Accepted | Y4NN 2026-09-26; research 2026-09-26; SRS §5.5; CONTRACT INV-EGR-04 |
| [ADR-0014](./0014-voice-expense-capture-on-device-only.md) | Say or type a movement in one line, understood on the device | Accepted | Y4NN 2026-10-16; CONTRACT INV-EGR-01/02 |
| [ADR-0015](./0015-category-suggestion-by-a-distilled-on-device-model.md) | Suggest a movement's category with a small model taught by a large one, run on the device | Accepted | Y4NN 2026-10-16; ADR-0014; CONTRACT INV-EGR-01/02 |
| [ADR-0016](./0016-daily-reminder-push-without-financial-data.md) | A daily reminder push that carries no financial data | Proposed | Y4NN 2026-10-17; CONTRACT INV-EGR-01/02 |
| [ADR-0017](./0017-movement-kind-in-the-quick-line.md) | Read the kind of movement in the quick line, and ask when it is not certain | Proposed | Y4NN 2026-11-01; ADR-0014 |
| [ADR-0018](./0018-personal-learning-from-corrections-on-the-device.md) | Learn the user's way of saying things from their own corrections, on the device | Proposed | Y4NN 2026-11-01; ADR-0017; CONTRACT INV-EGR-01/02 |
| [ADR-0019](./0019-two-ways-back-from-a-forgotten-passphrase.md) | Two ways back from a forgotten passphrase, both on the user's side | Accepted | Y4NN 2026-12-27; amends ADR-0006 |

---

*New consequential decisions land here as new, numbered, dated records.*
