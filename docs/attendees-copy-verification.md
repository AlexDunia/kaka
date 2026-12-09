# Attendees communication and reporting verification

## Verified problem and source trace

WorkspaceAttendees previously displayed `attendeePage.total` for expected guests,
but calculated arrivals and their denominator from the current page's loaded guests
intersected with the current page's purchases. These are independently paginated.
That explains how a full guest total can appear beside `0 of 0`; it does not establish
that the reported 1,818 guests is the correct retained capacity for a live event.
The first card also counted only the loaded purchases, including unpaid orders.

The existing eventOperationsService endpoints feed liveAttendeesModel. Laravel's
EventOperationsController authorizes access through EventAccessService. Purchase
snapshots in order_items supply ticket names, units, table sizes, prices, discounts
and refunds. Orders supply buyer identities and paid_at. Payments supply verified
provider evidence. Attendee.entries is maintained transactionally by AdmissionService;
counting each attendee once when entries > 0 avoids counting repeat entry as another guest.

## Changes and files

Frontend:

- `src/components/event-workspace/WorkspaceAttendees.vue`: requested tabs, cards,
  headings, filters and View sale copy; added Amount paid; split purchase date/time.
- `src/components/event-workspace/liveAttendeesModel.js`: maps server summary,
  product breakdowns, payment evidence and paid_at, preserving unknown values.
- `src/components/event-workspace/attendeeFormat.js`: quantities, mixed products,
  table capacity, arrival captions and currency formatting.
- `src/assets/event-workspace/attendees.css`: only makes room for the new column;
  preserves mobile row presentation and existing filter positions.
- `scripts/check-attendee-copy.mjs`: updated rendering, missing-data and copy checks.

Backend:

- `app/Http/Controllers/Api/EventOperationsController.php`: additive reporting fields
  and a completed-sale scope; aggregates in SQL and bounded lookups, without per-sale reads.
- `tests/Feature/AttendeesSalesReportingTest.php`: persisted checkout, payment,
  pagination, mixed products, refund, authorization and validation checks.

## API contract and counting rules

The existing GET `/api/event-operations/{event}/purchases` accepts optional boolean
`sales_only=1`. The Attendees page sends it with existing `group_orders=1`.
Other callers retain their existing scope when they omit sales_only.

- Completed statuses: paid, registered, partially_refunded and historical refunded sales.
  Pending, failed, expired, cancelled and review orders do not count as sales.
- `summary.sales`: distinct matching purchases across all pages, not distinct buyers.
- `summary.guests`: retained quantity multiplied by historical people_per_unit across
  every event line belonging to matching purchases. Uses the shared retained-units
  rule, including zero entitlement for legacy refunded orders.
- `summary.arrived`: distinct attendee records with entries > 0 for those purchases,
  excluding refunded/void credentials and refunded order entitlement. Exits do not
  erase prior arrival. The row and card use the same scope and exclusion rules.
- Grouped rows add `products` (ticket_name, unit_type, people_per_unit, quantity) and
  `amount_paid_minor`. guest_places now uses retained capacity rather than issued-row
  count. Product descriptions show original purchases; guest totals exclude refunds.
- Amount paid is the event's charge after discounts and recorded refunds, before
  organiser fees. It requires a verified successful matching Paystack capture, or a
  server-confirmed zero-charge order. A refunded legacy flag without monetary evidence
  displays unavailable. Mixed-currency event rows display unavailable instead of
  combining currencies. Refunded rows show an After refund caption.
- Purchase date uses paid_at, or created_at for zero-charge registered orders.
  Missing timestamps, counts, currency or payment evidence are labelled unavailable.
- Search/source/ticket/arrival filters select matching purchases; their complete event
  contents and summary totals remain consistent across pagination.

No migrations or new endpoints. No additional frontend requests or dependencies.
Existing check-in writes, permissions and retry/idempotency behavior are unchanged.

## Actual checks

- Focused ESLint and Prettier: passed.
- `node scripts/check-attendee-copy.mjs`: passed.
- `node scripts/check-attendee-loading.mjs`: passed, including request deduplication,
  failures, retry recovery and access loss.
- `npm run build`: passed, 715 modules.
- PHP syntax check and scoped Pint: passed.
- `php artisan test --filter='AttendeesSalesReportingTest|SharedReportingTest|RegistrationAdmissionTest'`:
  29 passed, 1 skipped, 335 assertions. The skipped MySQL query-plan check does not
  run on SQLite. Tests used the existing SQLite in-memory database, real persisted
  checkout records and fake provider responses; no live financial operations.
- Scoped `git diff --check`: passed for frontend changes.

## Integration and remaining verification

Deploy the backend controller before the frontend, then run the existing Laravel
test command above. No migration or configuration change is needed. Older backends
will show unavailable summary/payment data; they must not be used for release testing.

Ready for end-to-end testing. Authenticated browser checks at desktop/mobile widths,
live-event reconciliation (including the event showing 1,818), and the MySQL query-plan
check remain outstanding. No live database or provider verification was performed.
Historical payment evidence and paid timestamps that were never recorded cannot be
reconstructed by copy changes. The existing complete-arrival filter is retained.
