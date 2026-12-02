# Visitor-to-purchase conversion verification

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
