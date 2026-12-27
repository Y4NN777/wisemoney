# UX Simplification — Target Design

Status: IMPLEMENTED (2026-09-24) · 2026-09-19 · Explanation · Reference model: MyMoney (entry-first tracker)
Problem: users get lost; the loop costs too much (walkthrough: first expense ≈ 12 interactions, 3 screens, plus a 4-slide setup preview).

## Decisions

1. **Tabs: Home · Activity · Plan** + center capture FAB (replaces the Capture tab). Assistant leaves the tab bar → Home card once configured, entry in Settings. Settings moves to Home header.
2. **Home** = available balance + month received/spent/difference + 3–5 recent movements + at most one attention card. Charts move below the fold / into Activity.
3. **Activity** = existing `/operations`, promoted into the tab bar.
4. **Plan** = one scrolling page; Budgets, Goals, Planned, Recurring, Debts as collapsible sections; empty sections collapse to one quiet row (no five zero-tiles).
5. **Capture sheet** = amount-first, keypad focused; auto-creates a "Cash" account in the base currency on first save; categories filtered by direction, recents first, category optional; Transfer/Goal move into the sheet overflow; Manage (accounts/categories) moves to Settings.
   Amended 2026-10-05: Transfer and Goal stay as tabs of the sheet. They are real tabs with arrow keys since the accessibility pass, and an overflow would hide two of the three things the sheet does.
6. **Onboarding in one step**: delete the setup-preview slides; landing → passphrase → app. Device unlock offered after second unlock or in Settings. Remove the "Online backup is not connected" paragraph. No deployment/infrastructure vocabulary in user-facing strings.

7. **Visual detail — box rounding**: boxes stay rounded, but *consistently*. `index.css` defines the radius scale twice (fixed values at ~L125–130, then overridden at ~L258–261), so components round unevenly; rebuilt screens use one radius scale (cards / controls / focus ring) from a single token set.

8. **Copy — titles, not prose** (2026-09-25, reference MyMoney): no paragraph under a title on a primary screen (Home, Activity, Plan, Settings, setup); helper text is one line or lives in Help; chrome labels ≤ 6 words. Measured at 375 px after the strip: setup 17 words in the first viewport, Home 43, Activity 38, Settings 55. Guarded by `src/i18n.test.ts`.

Non-goals: no crypto changes, no feature removal, Swiss-ledger visual system unchanged.
Constraints: CONTRACT.md invariants and `dashboard-monthly-activity.md` semantics (transfers neutral, destination-determines-nature) apply as-is — not restated here.
