# Visitor-to-purchase conversion verification

## Page-view update — 9 December 2026

Follow-up correction on 9 December: real local tracking requests failed because
the existing schema lacked the older `source_key` column. Fully migrated isolated
databases had hidden this compatibility gap. Display tracking now inserts only
the fields it needs, and legacy lookup uses the existing `source_code` field.
No additional migration or customer-data changes were needed. A new isolated
MariaDB HTTP regression drops `source_key` and verifies anonymous visitors,
authenticated non-owners, repeat displays, duplicate requests and old clients:
**1 passed, 14 assertions** (10.46 seconds). The affected SQLite analytics,
attribution and reporting suites also passed: **36 tests, 542 assertions**
(11.05 seconds). Targeted Pint and whitespace checks passed. This follow-up did
not rerun the full suite, MySQL 8.0 or browser/device end-to-end verification;
the full-suite and MySQL results below belong to the preceding implementation.
Read-only migration status confirmed that the older promoter-attribution
migration is still pending locally, while the approved display migration ran.
No older migration was applied during this follow-up. Review that pending
attribution migration separately before a normal full migration/deployment;
do not infer that every earlier phase's local schema is current from the display
migration alone.
An already-open overview does not refresh on a timer: reload it to request the
latest total. The 30-second cache TTL is not an automatic refresh interval.

New public-page displays now have separate UUIDs. Reloads, returns and newly
displayed event/source routes count as new page views; retries reuse the display
ID. Duplicate requests cannot change a display's original visitor, source or
timestamp. Unique visitors and visitor-to-purchase conversion remain separate.
Canonical slug replacement does not count twice. Background pages wait until
visible. Back/forward-cache returns count as new displays. Tracking remains
non-blocking, with the existing five-second timeout, one bounded network/5xx
retry and maximum 250 ms checkout attribution wait.

Signed-in owners viewing their own public event are excluded on both client and
server. Other authenticated visitors still count. Known bot/crawler user agents
are ignored; existing input validation, event visibility guards and the 120/minute
IP limiter remain. Raw IP addresses and user agents are not stored.

Historical source observations, purchase attribution and hourly counts are
preserved. Older clients without `view_id` retain hourly deduplication. The
overview shows recognised visitors, its generation time in the event timezone,
and an explanation when historical hourly views are included. It keeps the
existing 30-second memory cache; no polling or additional analytics requests were
introduced. A confirmed local MariaDB defect was also fixed: legacy source
recency updates now explicitly retain `view_bucket`, preventing its implicit
`ON UPDATE` timestamp behaviour from moving historical hourly buckets.

### Actual verification

- `php artisan test --compact`: **337 passed, 26 skipped, 2,998 assertions**,
  209.70 seconds, SQLite `:memory:`. Skips are database-specific cases, not passes.
- `php scripts/test-isolated-database.php` with `DashboardAnalyticsTest`,
  `PromoterAttributionTest` and the two new `EventConcurrencyTest` cases:
  **25 passed, 400 assertions**, 192.04 seconds on disposable MySQL **8.0.42**.
  Actual parallel processes verify duplicate requests waiting for an uncommitted
  insert. Partial column/index migration execution and repeated recovery preserve
  the original rows.
- Same helper with the analytics and attribution suites on local MariaDB
  **10.4.32**: **23 passed, 378 assertions**, 28.30 seconds after the timestamp fix.
- `node scripts/check-event-page-views.mjs`,
  `node scripts/check-promoter-tracking.mjs`,
  `node scripts/check-earnings.mjs`: passed. These use real component/service logic
  with isolated API mocks; they are not browser/device end-to-end certification.
- Targeted ESLint, Laravel Pint (10 PHP files) and whitespace checks: passed.
- `npm run build`: passed, 31.07 seconds. Event-page JS is approximately
  43.30 kB / 14.24 kB gzip. Tracking adds **49 JSON bytes** per display, no new
  dependencies/tables/jobs, one POST normally and at most one retry. The existing
  isolated overview measurement used 32 queries, 8,914 response bytes and
  109.599 ms on this contended local test run; this is not a hosting capacity or
  percentile latency claim.
- With the user's explicit approval, only the new migration was applied to the
  existing local database at `127.0.0.1:3307` (70.37 ms). Before/after fingerprints
  matched for **all 3,662 pre-existing traffic rows**. The display key and unique
  index were verified. No customer analytics were fabricated for testing.

### Files and integration

Frontend: `src/services/eventViewService.js`, `src/pages/EventDetails.vue`,
`src/components/event-workspace/WorkspaceOverview.vue`,
`scripts/check-event-page-views.mjs`, `scripts/check-promoter-tracking.mjs`,
`scripts/check-earnings.mjs`, this report and `docs/PRODUCT_AND_SECURITY.md`.

Backend: `app/Http/Controllers/Api/EventTrackingController.php`,
`app/Models/EventTrafficView.php`, `app/Providers/AppServiceProvider.php`,
`app/Services/Dashboard/EventAttributionService.php`,
`app/Services/Dashboard/DashboardAnalyticsService.php`,
`database/migrations/2026_12_09_000001_count_event_page_displays.php`,
`tests/Feature/DashboardAnalyticsTest.php`, `tests/Feature/PromoterAttributionTest.php`,
`tests/Feature/EventConcurrencyTest.php`, `tests/Support/event-editor-worker.php`.

The existing `POST /api/events/{event}/track-view` accepts optional UUID `view_id`;
older clients remain compatible. Overview traffic adds boolean
`includes_legacy_views`. Existing response fields and attribution rules remain.

Local activation is complete. For another environment, back up the database,
deploy the backend under the normal maintenance procedure, and run this migration
before exposing the new backend/frontend:

```powershell
cd C:\Users\HP\kakabackend
php artisan migrate --path=database/migrations/2026_12_09_000001_count_event_page_displays.php --force
cd C:\Users\HP\kaka
npm run build
```

Use the equivalent repository paths on hosting, refresh the existing PHP deployment
cache/processes as needed, and publish the matching frontend build. The migration
adds nullable `view_key` and its event-scoped unique index before removing the old
hourly unique indexes. It can be rerun after partial execution and is forward-only;
do not restore an hourly unique index over newly recorded repeat displays.
Production migrations/deployment were not performed.

Remaining limits: historical reloads cannot be reconstructed. Signed-out owners
cannot reliably be distinguished from other visitors. Browser identifiers are
estimates, not cross-device people; cleared storage, blocked tracking, spoofed bot
agents, throttling and exhausted network retries affect coverage. No session
metric, fingerprinting service, new polling loop or analytics vendor was added.
Ready for browser end-to-end verification using an isolated event; actual device,
weak-network visual and production-host verification remain unexecuted.

## Original verification — 30 November 2026

Date: 30 November 2026.

## Verified result

The existing Laravel conversion calculation works. A read-only check of local event
30 returned 13 hourly-deduplicated views, one unique visitor, zero converted
visitors and no orders for that event. Its displayed 0% was therefore correct.
No local development records were modified to produce a nonzero result.

The full isolated HTTP test journey now verifies: two anonymous visitors, one
checkout, 0 converted visitors while payment is pending, then one converted
visitor and 50% conversion after server-side payment verification. Repeating
checkout initialization, payment verification and hourly visits does not inflate
the unique-visitor conversion percentage.

## Issues fixed

- The frontend generated a different anonymous ID for every call when localStorage
  access failed. It now retains one in-memory ID for visits and checkout, validates
  stored UUIDs and replaces corrupt values.
- A transient tracking error previously lost that view without retry. Tracking now
  has a five-second request timeout and one bounded retry for network/5xx failures,
  reusing the identical payload. Client validation/access/rate-limit failures and
  cancellation are not retried. A failed page tracking attempt can be tried again
  on a later event load rather than remaining marked as completed.
- An archived event could still receive tracking writes if its status was active.
  The backend now ignores archived events, matching public event availability.

## Files changed in this phase

Frontend:

- `src/services/eventViewService.js`
- `src/pages/EventDetails.vue`
- `scripts/check-event-conversion.mjs`
- `AGENTS.md`
- `docs/PRODUCT_AND_SECURITY.md`
- `docs/conversion-tracking-verification.md`

Backend:

- `app/Http/Controllers/Api/EventTrackingController.php`
- `tests/Feature/DashboardAnalyticsTest.php`
- `AGENTS.md` (pointer to the shared product/security guidance)

Existing unrelated design changes and backend automation changes were preserved.
There are no new database migrations, application dependencies or API contract changes.

## Verification

- `node scripts/check-event-conversion.mjs`: passed. Stable identity with normal,
  corrupt, blocked and quota-limited storage; shared checkout identity; source
  validation; bounded retries and terminal HTTP failures.
- `npx eslint src/services/eventViewService.js src/pages/EventDetails.vue`: passed.
- `npm run build`: passed.
- `php vendor/bin/phpunit tests/Feature/DashboardAnalyticsTest.php tests/Feature/CommercePaymentLifecycleTest.php`:
  38 tests, 323 assertions passed, using explicit testing environment settings and
  SQLite `:memory:` rather than the development database.
- Laravel Pint on the two changed PHP files: passed after formatting.
- The backend suites cover ownership isolation, actual tracking-to-payment-to-
  dashboard flow, source attribution, duplicate orders/verification/webhooks,
  wrong amount/currency, forged webhook signatures, failed-payment retry,
  invalid tracking payloads, draft/archive exclusion and the 120/minute IP limiter.

The SQLite tests verify retry/idempotency behaviour. This phase did not perform a
multi-process concurrency test against the deployment database, a live Paystack
charge, or browser-driven end-to-end verification.

## Integration and readiness

Both working repositories have already been updated. To move these changes to
another environment, deploy the frontend files and the backend tracking guard
together through the normal build/release process. No endpoint changes, migration,
seed data, credentials or environment variables are required. Restart long-running
PHP workers or refresh the PHP deployment cache as required by that environment.

Ready for browser and Paystack test-mode end-to-end testing. Open an active public
event in two separate browser profiles, complete one test-mode purchase, reload
the organiser overview and expect 50% if these are the event's only measured
visitors. Repeating verification must leave the result unchanged. Use a fresh test
event to avoid mixing this exercise with existing analytics.

Coverage limits: browser IDs are not cross-device identities; blocked tracking can
be missed; the storage-blocked fallback survives SPA navigation but not a full
reload; legacy orders without visitor IDs cannot be reconstructed accurately.
