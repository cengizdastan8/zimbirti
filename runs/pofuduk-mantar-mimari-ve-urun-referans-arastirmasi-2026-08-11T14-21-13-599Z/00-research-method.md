# Research Method

Scope: improve Pofuduk Mantar architecture and product direction using existing open-source implementations and official platform documentation.

Method:

- Inspect current local codebase before edits.
- Review official Android and Play Billing docs for platform constraints.
- Review open-source repositories in four groups:
  - email/mobile inbox;
  - shared inbox/helpdesk;
  - Android notification listener/history;
  - task/productivity inbox.
- Extract patterns, not code:
  - unified inbox;
  - local-first/offline queue;
  - smart filters;
  - conversation detail;
  - pin/snooze/archive triage;
  - activity/audit log;
  - permission onboarding.
- Apply only the smallest architectural change that improves the current app without pulling large dependencies.
