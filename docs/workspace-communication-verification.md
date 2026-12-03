# Workspace communication and check-in — 2 December 2026

## Verified problems and changes

- Weekly graph dates lacked a dominant, familiar label. Each displayed week now has
  “Week 1”, “Week 2”, etc., with smaller dates and its actual date range preserved.
- Shared card heading backgrounds and borders are slightly softer. Symmetric
  padding and the existing typography/layout remain intact.
- Check-in counts and the latest identity previously depended on paginated data.
  Laravel now returns event totals and the latest confirmed entry independently of
  attendee/history pagination. Names come from the actual scanned attendee IDs,
  rather than assuming the buyer or first person on a shared ticket entered.
- Before the first entry, the scan hero explains what to do. Counts and activity
  appear after a confirmed entry. Entry availability follows the same server rule
  used when saving a scan; exits remain subject to existing server validation.
- Door guest details no longer show the transient controls strip, receipt or
  purchase hero. Person/ticket fields appear first, with check-in status below.
  A stable scan action retains access to entry/exit scanning.
- Social links distinguish most buyers from highest measured conversion rate,
  including ties. Discount rankings use completed purchase counts, across the
  event rather than just the current code page. Neither is labelled ROI.
- Notification summaries name the event, amount and discount partner in a sentence.
  These are cumulative server-backed summaries, not a new persistent notification
  delivery service. They do not invent individual sale times.

## Files modified in this phase

Frontend components under `src/components/event-workspace/`:
`WorkspaceOverview.vue`, `WorkspaceDoorCheckin.vue`, `WorkspaceAttendees.vue`,
`WorkspaceGuestCard.vue`, `WorkspacePromote.vue`, `WorkspaceDiscountCodes.vue`,
`WorkspaceNotifications.vue`.

Style: `src/styles/workspace-card-headings.css`.

Regression checks under `scripts/`: `check-sales-chart.mjs`,
`check-door-workspace.mjs`, `check-attendee-copy.mjs`,
`check-promotion-communication.mjs` (new).

Backend under `C:/Users/HP/kakabackend/`:
`app/Http/Controllers/Api/AdmissionController.php`,
`app/Services/AdmissionService.php`,
`app/Services/Dashboard/DashboardAnalyticsService.php`,
`tests/Feature/RegistrationAdmissionTest.php`,
`tests/Feature/DashboardAnalyticsTest.php`.

## Database and API

No migrations or new endpoints. Existing admission writes retain transactions,
ticket locking, permission checks and idempotent request keys.

- `GET /api/event-operations/{event}/admission` adds `summary` with `has_entries`,
  `latest_entry` (`attendee_name`, `count`, `occurred_at`) and `totals` (`guests`,
  `checked_in`, `inside_now`, `not_arrived`). Door staff receive no names or event
  totals, and their latest entry is entrance-scoped. Entrances add `can_check_in`
  and `entry_reason`. Event metadata now includes `ticket_mode`.
- Existing overview response adds `promotion_performance.discounts`: up to five
  discounts ranked by completed purchases, with IDs, codes, names, partners,
  purchase counts and revenue after recorded refunds. Pending and fully refunded
  orders are excluded. Discount use counts cannot establish a visit conversion
  rate, and promotion spending is not available to calculate ROI.

## Commands actually run

- `npm.cmd run build`: passed, 704 modules.
- ESLint on the seven changed Vue components and new promotion script: passed.
- Prettier on changed components, style and regression scripts: completed.
- `node scripts/check-sales-chart.mjs`: passed.
- `node scripts/check-door-workspace.mjs`: passed.
- `node scripts/check-attendee-copy.mjs`: passed.
- `node scripts/check-card-headings.mjs`: passed, 49 groups across 15 components.
- `node scripts/check-checkin-overview-sync.mjs`: passed.
- `node scripts/check-promotion-communication.mjs`: passed.
- Backend Pint on the five changed PHP files: completed.
- `php artisan test --compact --filter="RegistrationAdmissionTest|DashboardAnalyticsTest|DoorGuestFiltersTest|EventConcurrencyTest"`:
  26 passed, 14 skipped, 365 assertions in the isolated configured test database.
  Skipped checks include those requiring a separate MySQL concurrency environment.

## Integration and limits

Keep the five backend files above with this frontend change. No migration is
required. Restart any long-running Laravel application workers after deploying;
run Laravel on port 8000 and Vite on port 5174 for local end-to-end testing.

Ready for end-to-end testing with both repositories updated. Browser visual review,
physical camera scanning, and MySQL row-lock concurrency verification remain
pending; automated server-rendered and SQLite tests do not replace those checks.
