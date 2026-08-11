# Implementation Plan

## Current Problem

Pofuduk Mantar had useful inbox features, but the main list still behaved like a notification log plus helpdesk metadata. Mature inbox/task/helpdesk apps converge on a simpler pattern: smart views on the list, detailed triage controls inside the item detail.

## Decision

Keep the app local-first and avoid adding backend/dependency weight. Add the smallest durable triage model that moves the product toward a real inbox:

- `isPinned`
- `snoozedUntil`
- `archivedAt`
- smart views over the same local message model

## Files

- `src/app/page.tsx`
  - extend `InboxMessage`;
  - add `InboxView`;
  - normalize triage fields;
  - add smart-view selectors;
  - replace main command filter with smart-view filter;
  - add detail quick actions.
- `scripts/web-smoke.mjs`
  - update smoke test to smart views.
- `docs/pofuduk-mantar-architecture.md`
  - document current and target architecture.

## Acceptance

- Main list stays visually calm.
- `OK`, `SLA`, and `Neden?` remain absent from the main list.
- Smart views work:
  - `Gelen`
  - `Onemli`
  - `Yildizli`
  - `Ertelenen`
  - `Arsiv`
- Existing notification capture and storage still work.
- Build, lint, web smoke, Android build pass.
