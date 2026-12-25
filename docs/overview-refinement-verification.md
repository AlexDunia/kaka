# Organizer Overview refinement — 15 December 2026

## Current timing integration

The real application and static preview now use the progression **N days to go → Tomorrow → Today → Happening now → Ended**. Tomorrow/Today use the event's local calendar. Happening now begins at the exact start; Ended begins at the exact end. Explicit end times keep overnight events live across midnight. With no explicit end, the existing Laravel policy remains the next event-local midnight. Draft/cancelled/postponed override the clock. Invalid or missing schedule data does not claim a live event.

Laravel's new `app/Support/EventTiming.php` resolves timing once for `DashboardAnalyticsService::eventListItem`, reused by list and Overview responses. It adds `event.timing` (`state`, `label`, `as_of`, `tomorrow_at`, `today_at`, effective `ends_at`). Existing `status` and `phase` values retain compatibility; the exact end boundary is corrected to be exclusive. No new endpoint, database query, migration, business-record write, notification or commerce change is introduced.

Frontend `overviewModel.js::eventTiming` consumes these server day/end boundaries and current labels. It advances a cached response locally at time boundaries and supplies compatibility/static behavior for responses without the additive field. The hero, sidebar, event list and event-page preview now use this shared presentation logic instead of separate label maps. The hero and preview clocks update at start/end/minute boundaries and resync on focus/visibility; hidden pages stop their timers. Event-list labels use the same resolver when the list renders; this change does not add background polling to the list. Paused/scheduled/closed/sold-out sales conditions remain separate from event timing. The hero has one timing status, without a repeated countdown line.

Static preview adds explicit Tomorrow and Today choices and keeps them truthful near midnight and DST. Static event phases and days remaining reuse the frontend resolver instead of separate date comparisons. Sample records remain unchanged.

Files for this timing phase: backend `app/Support/EventTiming.php`, `app/Services/Dashboard/DashboardAnalyticsService.php`, `tests/Unit/EventTimingTest.php`, `tests/Feature/EventTimingContractTest.php`; frontend `overviewModel.js`, `WorkspaceEventCountdown.vue`, `WorkspaceOverview.vue`, `EventWorkspace.vue`, `WorkspaceEvents.vue`, `WorkspaceEventPreview.vue`, `src/demo/data.js`, `src/demo/overviewScenarios.js`, `scripts/check-event-timing.mjs`, and `scripts/check-overview-scenarios.mjs`.

Executed checks: `php artisan test --filter=EventTiming` passed 4 tests/48 assertions; `php artisan test --filter=DashboardAnalyticsTest` passed 18 tests/329 assertions, both using the configured SQLite in-memory test database. `node scripts/check-event-timing.mjs` passed 16 shared PHP/JS cases plus cached transitions, without database access. Countdown, summary, static scenarios, static-mode, guided-navigation and non-static isolation scripts passed. Targeted ESLint, Pint for the three new PHP files, PHP syntax checking for the changed analytics service, and the production build passed. No browser screenshots or manual visual acceptance are claimed.

Integration: ship the backend helper with the modified analytics service, then build the updated frontend. There is no migration or data backfill. Older API responses remain supported by the frontend. Timing describes the event start/end already returned by the API; this phase does not introduce a recurring-occurrence selection API or change series scheduling. Ready for end-to-end testing; visual review remains outstanding.

## Current correction: static templates first

The user's follow-up supersedes the earlier design decisions below. The original best-selling ticket and best-day cards and their established headings are restored. The newly added daily sales table and detached best-day sentence are removed. The compact replacement ticket table is removed.

A **Test state** dropdown now appears immediately before notifications, only on the static Overview. It offers the current preview event plus draft, published with no purchases, tickets selling, approaching, sold out, event day, ended, sales paused, postponed, scheduled sales, closed sales and cancelled. Switching states uses temporary, read-only sample reports. It does not add events or mutate saved preview records, Laravel data or the database. Changing events resets the selection; choosing the current preview restores the loaded report. Other pages continue to use their existing preview records.

The screenshot's mismatch was verified in the static adapter: week-scoped ticket counts were combined with all-time money and sharing-link totals. Period money, source counts and discount use now come from the same local purchase rows. Scenario fixtures derive daily totals, weekly totals, ticket products, group admissions, revenue and attribution from one consistent record set. Existing static best-day and buying-time insights now derive from their data; tied days are labelled as ties. Weekly money uses the established readable amount treatment.

Current changes are in `EventWorkspace.vue`, `WorkspaceOverview.vue`, `WorkspaceWeeklySnapshot.vue`, `overview.css`, `src/demo/overviewScenarios.js`, `src/demo/data.js`, `src/demo/adapter.js`, and the Overview summary/scenario checks. No backend files, API contracts, database migrations or deployment changes are required. Run the existing frontend on port 5174 and use the existing static preview.

Verification for this correction: `check-overview-scenarios.mjs` passed, including actual selector handlers, state reset, period consistency, paid/free variants and unchanged saved records; the same script with `--live` passed, confirming the selector is absent and its handler cannot override non-static data. `check-overview-summary.mjs`, `check-overview-copy.mjs`, `check-static-mode.mjs` and `check-overview-navigation.mjs` passed. Targeted ESLint passed. The production build passed with 728 modules in 27.62 seconds; that is a build duration, not a runtime benchmark. Formatting and targeted diff whitespace checks completed.

Visual verification remains unavailable: the browser access host was unavailable and native Chrome approval timed out. No screenshot or visual acceptance claim is made. Ready for review and browser testing of the static templates; backend work is deliberately deferred under the latest instruction.

The remaining sections record the earlier checkpoint and are superseded where they describe removed/replaced cards or future backend scope.

This is a frontend implementation checkpoint, not completion of every requirement in the supplied brief. No production deployment was performed.

## Audit and verified problems

Inspected `WorkspaceOverview.vue`, `WorkspaceWeeklySnapshot.vue`, `WorkspaceEventCountdown.vue`, `overviewModel.js`, `EventWorkspace.vue`, shared guided navigation, dashboard services/store, attendee week filtering, router scroll behavior, Overview styles, existing checks, emoji component, and project product/security and voice guidance. Read Laravel dashboard routes/controller, dashboard analytics and financial/attendance aggregation. The existing historical reference review is useful context but its endpoint-gap descriptions are outdated.

Verified problems: page views occupied the fourth primary metric while expected admissions were far below it; countdown context was detached from the banner; large independent best-ticket and best-day cards offered limited information; current-week comparisons used a full previous week despite an available comparable-period field; weekly reporting imposed a one-second minimum wait; next actions did not adapt to lifecycle; calendar-day stage logic could mark an overnight event completed while still running.

The audit did not comprehensively re-verify every previous commerce phase, schema, policy, notification, promoter and recurrence path. Existing authorization and financial logic were inspected, not independently security-certified.

## Research and design judgments

- [Humanitix event overview](https://help.humanitix.com/en/articles/17455661-understanding-your-event-overview): documents ticket totals, ticket-type tables and explicit recurring-date reporting scope. This supports a compact ticket breakdown and clearly labelled scope; it does not establish that Rush Hour's usability is validated.
- [Ticket Tailor navigation](https://help.tickettailor.com/en/articles/16860588-where-can-i-find-settings-in-ticket-tailor): distinguishes overview snapshots from dedicated order management. Kept detailed purchase management in the existing destination.
- [Ticket Tailor revenue definition](https://help.tickettailor.com/en/articles/6671601-how-is-my-revenue-calculated): illustrates why revenue definitions must be explicit. Rush Hour retains its own backend calculations; no competitor's financial definition was imported.
- [Unicode emoji FAQ](https://www.unicode.org/faq/emoji_dingbats.html): native artwork/support varies by platform. Rush Hour already uses shared image artwork, so retained that implementation instead of replacing it with native glyphs.
- [W3C ARIA in HTML](https://www.w3.org/TR/html-aria/): retained decorative emoji hiding through the existing component, without hiding heading text or controls.

Prioritizing admissions, reducing repeated empty promotional cards and using inline ticket expansion are design judgments aligned with the supplied brief. No human usability study was conducted. Production competitor accounts, Mobbin/Pinterest/Behance/Dribbble composition reviews and the full requested research set were not completed.

## Implemented behavior

| Area | Before | After |
| --- | --- | --- |
| Banner | Countdown in a later standalone card | Compact event-local countdown in banner, using existing timer and visibility/focus resync |
| Selling summary | Sales, money, inventory, page views | Sales, money, inventory, expected retained admissions; today's sales when supplied |
| Event day | Selling-focused summary | Expected guests, check-ins, currently inside, availability |
| Completed | Inventory still prominent | Sales, ticket revenue, check-ins, expected admissions; all-time reporting initially selected |
| Draft | Sales-oriented content/actions | Summary, sales and audience sections omitted; continue-setup action retained |
| Ticket types | Single large leading-ticket card | Compact sold/available table, first five rows, accessible local expansion |
| Best day | Large independent card, including empty states | Compact selected-period insight; omitted for zero sales or ties |
| Weekly comparison | Current partial week vs full prior week | Uses backend equivalent elapsed-period units; historical weeks still compare complete weeks |
| Reporting | Artificial one-second delay | Displays completed requests immediately; independent retry and stale-request guards retained |
| Promotions | Empty feature cards always shown | Unconfigured empty cards omitted; existing configured reporting retained |
| Navigation | Shared guided navigation | Reused for all new links, including event/week-scoped purchases |
| Context | Week/expansion lost across workspace tabs | Temporary parent-owned week and expansion context, cleared on event change |

The selling hierarchy is banner/summary, verified financial attention when applicable, weekly reporting, ticket types, attendance when relevant, audience/buyer information, contextual actions and snapshot timestamp. Page views remain in audience reporting. Existing artwork, tokens, fonts, surfaces, header, content rail, navigation and focus treatment remain. Small-screen summaries use two columns. Decorative section artwork stays left of meaningful heading text using the shared emoji component and its existing spacing/accessibility treatment.

Live events crossing midnight use their explicit end instant. Cancelled/postponed phases suppress promotional next actions. These are supported phase presentations, not proof that every lifecycle state is exposed correctly by the current API. Current backend event summary lacks sufficient recurrence and sales-scheduling metadata to fulfill the entire lifecycle specification.

## Financial, attendance and security boundaries

Ticket revenue still comes from the matching currency group and remains unknown when payment evidence requires review. It is not labelled profit or available payout cash. Expected guests use `sales.admission_entries_covered`, not ticket units or a downloaded guest list. Attendance uses existing server aggregates. Current-inside is displayed separately from historic check-ins; no unsupported nonattendance inference was added. Promotions remain separate overlapping measures.

The inspected dashboard controller authorizes event updates before overview/week reads. No authentication, authorization, settlement, refund, webhook, admission or attribution rules changed. New navigation URLs contain event/report filters, not guest personal information. Temporary context contains only period and expansion state. No new dependencies, tracking, polling, notifications, financial writes or external messages were added.

## Verification actually performed

- `node scripts/check-overview-summary.mjs`: passed; lifecycle rendering, compact ticket list, exact money, currency/event isolation, cached response use, unknown admissions/revenue, reset and failure/retry.
- `node scripts/check-overview-countdown.mjs`: passed; offsets, daylight saving, invalid dates, overnight stage, cancelled/postponed state, timer transitions, visibility/focus resync and cleanup.
- `node scripts/check-overview-copy.mjs`: passed; comparable-period wording, all-time/zero/unknown states, discount limits and omitted unconfigured promotion cards.
- `node scripts/check-overview-navigation.mjs`: passed; ordered cues, readiness, cancellation, history, reduced motion and workspace integration.
- Targeted ESLint on changed Vue/JavaScript components: passed.
- `npm.cmd run build`: passed, 727 modules; final recorded build 30.16 seconds. This is a build duration, not runtime performance evidence.
- Prettier run on changed components/styles/checks.
- `node scripts/check-overview.mjs`: failed before assertions because pre-existing import `/src/services/dashboardPreview.js` no longer exists. Did not replace the missing legacy fixture or claim this suite passed.

Concurrent SSR checks sometimes logged an occupied Vite HMR port; the listed passing processes exited successfully. These checks render components and exercise handlers; they are not browser end-to-end tests.

Browser inventory reported the browser access host unavailable. Native Chrome access was denied. No screenshots were captured, and no desktop/mobile visual, touch, keyboard-focus, zoom, poor-network, low-powered-device or real-organizer five-second assessment is claimed.

No comparable runtime baseline, database query count, query plan or load benchmark was collected. Historical 29-query/85ms figures were not reused as current measurements. Backend code/query definitions were not changed. Removing the explicit 1,000ms frontend wait is verified by source inspection, not a measured end-to-end speedup.

## Modified files

- `src/components/event-workspace/WorkspaceOverview.vue`
- `src/components/event-workspace/WorkspaceWeeklySnapshot.vue`
- `src/components/event-workspace/WorkspaceEventCountdown.vue`
- `src/components/event-workspace/overviewModel.js`
- `src/components/event-workspace/EventWorkspace.vue`
- `src/assets/event-workspace/overview.css`
- `scripts/check-overview-summary.mjs`
- `scripts/check-overview-copy.mjs`
- `scripts/check-overview-countdown.mjs`
- This verification record.

Unrelated pre-existing inaccessible/deleted `tmp/pdf-reader` paths were left untouched.

## Integration and outstanding work

No migrations, API contract changes or backend file changes. Use the existing Laravel service on port 8000 and frontend on 5174. Existing reads remain `GET /api/dashboard/events/{event}/overview` and `GET /api/dashboard/events/{event}/sales-week?week=all|YYYY-MM-DD`. Purchase navigation uses the existing `view=attendees&period=week&week=YYYY-MM-DD` contract. There is no backend patch to apply for this frontend checkpoint.

The full brief remains incomplete. Backend work still needs an audited last-sale timestamp, explicit recurrence/occurrence reporting scope, sales availability/scheduling metadata, historical-week monetary reporting and reliable lifecycle/operational attention contracts. Do not infer these from zero values or a past occurrence. Existing revenue is reused only where a matching all-time/current-week amount exists. Full payout/promoter summary refinement and validated draft publish requirements remain outstanding. Browser-back scroll restoration and all requested filter/graph continuity are not fully implemented; only period/expansion continuity within the current workspace is provided.

Before release: finish the missing data contracts and relevant isolated backend tests; repair the obsolete regression fixture; measure comparable runtime/query costs; inspect desktop/mobile screenshots across the requested sizes and states; verify touch, keyboard, reduced motion and long amounts/titles; run authenticated end-to-end flows. Proposed human tasks: identify event/time, sold tickets, revenue, availability and guests within five seconds; identify check-ins and explicit door action during a live event; identify final totals and payout destination after completion. These require real organizers.

Ready for development end-to-end testing of the implemented frontend paths: yes, with the existing backend. Ready to declare the full refinement accepted or production-ready: no.
