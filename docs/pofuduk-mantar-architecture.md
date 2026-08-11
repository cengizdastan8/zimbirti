# Pofuduk Mantar Architecture

Date: 2026-08-11
App: Pofuduk Mantar
Package: com.pofuduk.mantar

## 1. Current Architecture

Pofuduk Mantar is a local-first Android notification inbox built with Next.js static export inside a Capacitor Android shell.

```text
Android notifications
  -> TekPanelNotificationListener
  -> TekPanelCaptureStore SharedPreferences queue
  -> TekPanelInbox Capacitor plugin
  -> src/app/page.tsx localStorage inbox state
  -> shadcn-style mobile UI
```

### Native Layer

- `TekPanelNotificationListener` receives notification callbacks through Android `NotificationListenerService`.
- It extracts title/text/bigText/textLines, rejects empty or low-signal notifications, deduplicates by fingerprint, and writes accepted records to `TekPanelCaptureStore`.
- `TekPanelCaptureStore` persists a bounded JSON queue in Android `SharedPreferences`; current max is 300 messages and 120 recent fingerprints.
- `TekPanelChannelStore` tracks known channels, discovered packages, enabled packages, and app icons.
- `TekPanelInboxPlugin` exposes queue read/clear, permission state, channel settings, channel scan, and listener rebind to the web UI.
- `TekPanelBillingPlugin` wraps Google Play Billing subscription status, purchase, restore, base plan lookup, and acknowledgement.

### Web Layer

- `src/app/page.tsx` currently owns most product logic in one file:
  - message and channel types;
  - normalization and localStorage persistence;
  - native bridge calls;
  - grouping into conversations;
  - local rule-based priority/tag/status inference;
  - billing/trial state;
  - tabs, detail panel, channel panel, paywall, settings.
- UI primitives live under `src/components/ui`.
- Styling tokens and custom app classes live in `src/app/globals.css`.
- Browser smoke test lives in `scripts/web-smoke.mjs`.
- Native smoke and MIUI notification repair scripts live in `scripts/native-capture-smoke.mjs`, `scripts/watch-android-capture.ps1`, and `scripts/fix-miui-notification.ps1`.

### Current Weak Points

- The web app is too monolithic; domain, storage, native bridge, and UI are tightly coupled in `page.tsx`.
- Main inbox previously exposed too many operational details at once.
- Messages had status/priority/tags but lacked durable triage primitives common to mature inbox systems: pin/star, snooze, archive, smart views.
- Native queue is reliable for V1, but there is no Room/SQLite historical store yet.

## 2. Reference Repositories Reviewed

Twenty open-source repositories were reviewed across inbox, helpdesk, notification listener, and productivity/task-inbox categories.

| Area | Repos | Useful patterns |
|---|---|---|
| Email/mobile inbox | [Thunderbird Android](https://github.com/thunderbird/thunderbird-android), [FairEmail](https://github.com/M66B/FairEmail), [Proton Mail Android](https://github.com/ProtonMail/android-mail), [Delta Chat Android](https://github.com/deltachat/deltachat-android), [Tuta](https://github.com/tutao/tutanota) | unified inbox, offline-first domain state, feature modules, thread/timeline detail, security-first minimal UI |
| Shared inbox/helpdesk | [Chatwoot](https://github.com/chatwoot/chatwoot), [Zammad](https://github.com/zammad/zammad), [FreeScout](https://github.com/freescout-help-desk/freescout), [Frappe Helpdesk](https://github.com/frappe/helpdesk), [LibreDesk](https://github.com/abhinavxd/libredesk) | conversation workflow, labels, notes, saved replies, assignment, SLA, custom views, snooze, macros, activity log |
| Android notification listener | [Notifications Recovery](https://github.com/Alfio010/notification-listener-android), [NotifyHistory](https://github.com/kemalatli/NotifyHistory), [NotificationTracker](https://github.com/Miihir79/NotificationTracker), [react-native-android-notification-listener](https://github.com/leandrosimoes/react-native-android-notification-listener), [NotificationListener-cordova](https://github.com/coconauts/NotificationListener-cordova), [notification_listener_service](https://github.com/X-SLAYER/notification_listener_service) | permission onboarding, duplicate suppression, local history, app filters, Room/MVVM, background/headless bridge ideas |
| Task/productivity inbox | [Tasks.org](https://github.com/tasks/tasks), [Nextcloud Deck Android](https://github.com/stefan-niedermann/nextcloud-deck), [Super Productivity](https://github.com/super-productivity/super-productivity), [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy), [Vikunja App](https://github.com/go-vikunja/app) | smart filters, card detail/activity, Capacitor/PWA packaging, multiple views over one item model, source/project grouping |

Official platform constraints checked:

- Android `NotificationListenerService`: listener callbacks and manifest/service permission model are the native foundation. Source: https://developer.android.com/reference/android/service/notification/NotificationListenerService
- Android package visibility: querying installed apps is sensitive and should use explicit `<queries>` instead of broad package access. Source: https://developer.android.com/training/package-visibility
- Google Play Billing subscriptions: subscription product can have multiple base plans/offers, matching the current `tekpanel_pro` base-plan plugin model. Source: https://developer.android.com/google/play/billing/subscriptions

## 3. Target Architecture

The product should stay local-first and privacy-first, but move toward a clear inbox architecture.

```text
native/
  notification listener -> bounded capture queue -> channel settings

web domain/
  normalize message -> conversation grouping -> triage rules -> smart views

web storage/
  localStorage V1
  future: IndexedDB or native Room mirror for larger history/search

web ui/
  Inbox smart views
  Conversation detail
  Channel settings
  Automation/settings/paywall
```

### Domain Model Direction

`InboxMessage` should be treated as an actionable card, not just text history.

Core fields:

- identity: `id`, `customerId`, `sourceApp`, `sourcePackage`, `senderName`
- content: `messageText`, `receivedAt`, `captureMethod`
- workflow: `status`, `commandState`, `priority`, `assignee`, `tags`, `nextAction`, `followUpDate`
- triage: `isPinned`, `snoozedUntil`, `archivedAt`
- notes/history: `notes`, `auditTrail`

### UX Direction

Main screen:

- keep dense and calm;
- show only smart views and compact message rows;
- hide noisy internals like SLA explanations, package names, and reason text from the list;
- expose richer decisions in detail.

Smart views:

- `Gelen`: active, not archived, not currently snoozed.
- `Onemli`: active records whose local signal is now/action/waiting.
- `Yildizli`: active pinned records.
- `Ertelenen`: snoozed records waiting for later.
- `Arsiv`: completed/archived records.

Detail screen:

- quick triage: star, snooze, archive;
- assignment/status/priority/tags;
- reason panel;
- follow-up date and internal note;
- quick replies;
- audit trail.

## 4. Applied In This Iteration

- Added `InboxView` smart-view architecture.
- Added durable triage fields to messages:
  - `isPinned`
  - `snoozedUntil`
  - `archivedAt`
- Replaced old command-state main filter with smart views:
  - `Gelen`
  - `Onemli`
  - `Yildizli`
  - `Ertelenen`
  - `Arsiv`
- Added detail actions:
  - `Yildizla`
  - `Ertele`
  - `Arsiv`
- Kept command-state controls in detail where they belong.
- Updated smoke tests to verify the new smart-view behavior.

## 5. Next Architecture Step

The next major refactor should split `src/app/page.tsx` into feature modules:

```text
src/features/inbox/
  domain.ts
  storage.ts
  native.ts
  selectors.ts
  InboxScreen.tsx
  ConversationDetail.tsx

src/features/channels/
  channel-domain.ts
  ChannelPanel.tsx

src/features/billing/
  billing-native.ts
  BillingSheet.tsx
```

That refactor should happen after the current smart-view behavior is verified on device, because it touches the blast radius of every screen.
