# Sample event and Overview verification

Verified on 30 November 2026 against the local Laravel database.

## Result

Event **31**, **Sample event - Rush Hour showcase**, belongs to the existing
organiser of event 30. Open `/dashboard/events/31` on the frontend, or select it
from My events. Refresh the browser once if its event list was already cached.
The original event was not populated with fictional purchases.

These are deliberately labelled fictional records persisted in Laravel, not
frontend mock fallbacks or real customer activity:

| Record or metric | Verified result |
| --- | ---: |
| Ticket types | 2 |
| Ticket capacity | 100 |
| Purchases | 12 |
| Issued tickets and attendee records | 18 each |
| Unique visitors / recorded views | 24 / 24 |
| Converted visitors | 12 |
| Visitor conversion | 50% |
| Gross ticket value | NGN 120,000 |
| Discounts | NGN 3,500 |
| Sample charged value | NGN 116,500 |
| Guests checked in and currently inside | 6 |
| Admission history movements | 6 |
| Sharing links | 7 |
| Discount codes / redeemed uses | 1 / 3 |
| Unsent message drafts | 1 |

Authenticated local HTTP requests confirmed matching Overview, attendees,
purchases, sharing, discounts, admission history and message results. The sample
uses `example.invalid` email addresses, encrypted random ticket credentials and
the existing registration/admission services. The message uses the supported
`event_update` purpose and `all_ticket_holders` audience.

## Problems and changes

- The original event's zero conversion was accurate because it had no completed
  orders. Existing analytics already aggregate persistent orders, visitors and
  ticket records; those calculation paths were retained.
- Check-in refreshed its own data but did not request refreshed Overview totals.
  Confirmed entries and exits now emit the existing refresh event through the
  workspace to the dashboard. Pending and denied scans do not trigger it.
- Added `demo:event {source}` in the backend. It requires the local environment
  and an existing organiser-owned source event. It creates a separate event in
  one transaction, serializes runs on the owner row, and leaves an existing
  matching sample unchanged. A failed creation rolls back and can be retried.
- Anchored the existing daylight-saving analytics test to 10 November 2026 so
  its fixed October purchase remains in the intended rolling 30-day window.

## Files changed in this phase

Frontend:

- `src/components/event-workspace/WorkspaceDoorCheckin.vue`
- `src/components/event-workspace/WorkspaceViews.vue`
- `scripts/check-checkin-overview-sync.mjs`
- This report.

Backend (`C:/Users/HP/kakabackend`):

- `app/Console/Commands/SeedDemoEvent.php`
- `tests/Feature/DemoEventTest.php`
- `tests/Feature/PromotionMessagingTest.php` (one test clock adjustment).

No migrations, API contract changes, dependencies or visual changes were added.

## Verification

- Isolated SQLite backend suites: `DemoEventTest`, `DashboardAnalyticsTest`,
  `CommercePaymentLifecycleTest`, `RegistrationAdmissionTest`,
  `PromotionMessagingTest`, `EventLifecycleIntegrityTest`:
  **92 tests, 791 assertions, no failures/errors, 1 skipped**. The skipped test
  requires MySQL/MariaDB query-plan inspection.
- New tests cover matching cross-page API totals, message audience count,
  sharing attribution, other-owner denial, local-only and invalid-source guards,
  preserved source data, repeat-run safety, rollback and retry. HTTP and mail
  fakes confirm the seed performs no external requests or sends.
- `node scripts/check-checkin-overview-sync.mjs`: passed. Tests pending, confirmed
  entry, confirmed exit and denied scan behavior in the component.
- `node scripts/check-attendee-loading.mjs`: passed, including refresh, request
  deduplication, failure, recovery and access loss.
- ESLint on the two changed Vue components: passed.
- `npm run build`: passed, 694 modules.
- Prettier on the changed frontend files and Pint/PHP lint on the new backend
  command and test: passed.
- A broader Pint check also flagged existing formatting in
  `PromotionMessagingTest.php`. Its unrelated formatting was left intact; the
  test change is limited to the fixed clock described above.
- `php artisan demo:event 30`: created event 31. A second invocation returned
  event 31 without duplicate purchases or admission movements.
- Actual local MySQL authenticated endpoint checks matched the table above.

Two pre-existing scripts, `check-door-checkin.mjs` and `check-overview.mjs`, could
not run because they import the missing `src/services/dashboardPreview.js` and
assume the former preview-data behavior. No production mock module was restored
to satisfy them. The focused current-component check and backend/API tests above
provide the verification for this phase.

## Integration and limits

Both repositories already contain their respective changes. No migration or
environment change is needed. Keep Laravel on port 8000 and Vite on port 5174.
To create/reuse the same sample on this local database:

```powershell
Set-Location C:/Users/HP/kakabackend
& C:/Users/HP/php-8.4.6/php.exe artisan demo:event 30
```

The command is not part of the default database seeder and refuses nonlocal
environments. Sample payment rows use provider `demo`, have no provider
transaction ID or verified timestamp, and create no settlement allocations,
delivery jobs or sent messages. Provider-verified automation deliberately
excludes them. They are not evidence that Paystack charged or settled money.

The sample starts live with a nine-hour event window at creation, so check-in
can be explored immediately. Re-running preserves the existing sample rather
than resetting its dates or overwriting edits. The lookup recognizes its original
title and description; changing those identifiers means a later run can create
another sample. Its quantities describe the initial seeded state and will change
if you use the event tools or visit its public page.

Normal Overview caching still lasts up to 30 seconds; server-side changes from
another device are not streamed live. Confirmed local scans now explicitly
refresh Overview. Multi-process MySQL concurrency and visual browser QA were
not executed. The current flow is ready for manual end-to-end review; real
payment testing still requires Paystack test transactions.
