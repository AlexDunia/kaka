# Sale details communication verification

## Source trace and verified gaps

The page reads the existing authenticated event-operations purchase endpoint through
eventOperationsService and liveAttendeesModel. EventAccessService authorizes the
event; the order must contain items for that event. Buyer names/email come from the
order snapshot. Ticket names, quantities, unit types, people per unit, discounts
and refunds come from historical order_items, rather than today's ticket products.
Attendees are separate seat records attached to those items and issued credentials.
RegistrationService creates named or unnamed seats and validates supplied answers;
it does not automatically make the buyer an attendee or assign companion relationships.

The local account flow accepts name/email/password through src/stores/auth.js and
AuthController. Google Socialite reads name/email/ID/avatar; no gender scope or
gender field is used. Neither User, Order nor Attendee establishes a company account,
company association, buyer-attending flag or companion relationship. Even matching
email/name cannot prove those relationships. The implementation therefore uses
neutral purchase descriptions and guest names/numbers, without self/companion claims,
gender inference or company-association wording.

The routes and RegistrationService support checkout/free-event registration and
organiser edits. No guest-specific public claim/assignment registration link exists.
No sharing/registration link, permission expansion or new workflow was introduced.

Previously, guest arrival timestamps came from paginated movement history grouped
by ticket. A table credential can cover several guests, so another seat's movement
could appear on a guest card. Missing history pages could also hide the latest time.

## Changes and files

Frontend:

- WorkspaceAttendees.vue: Sale details heading/footer, personalised purchase summary,
  clean event-specific facts, clickable existing guest chips, personalised ticket
  heading, line amounts and reduced duplicate explanations; preserves classes/styles.
- WorkspaceGuestCard.vue: More about / Has ... arrived headings, requested field
  labels, genuinely missing information, safe copy actions and guest-specific times.
- liveAttendeesModel.js: maps verified amounts, retained guest capacity, actual buyer
  first name, complimentary state and complete purchase type aggregates; retains
  original unnamed identity rather than treating generated labels as registered names.
- saleDetailsCopy.js: small pure helpers for neutral descriptions and arrival wording.
- bookingNavigation.js: Sale details and Back to sale/sales labels; destinations unchanged.
- scripts/check-attendee-copy.mjs: rendering and conditional-copy checks.

Backend:

- app/Http/Controllers/Api/EventOperationsController.php: additive purchase reporting.
- tests/Feature/RegistrationAdmissionTest.php: guest-specific table movement, duplicate
  scan, re-entry, missing payment evidence, invalid guest and ownership regression.

## Contract and behavior

GET /api/event-operations/{event}/purchases/{publicId} retains its existing fields and adds:

- totals.amount_paid_minor: verified event charge after discounts and recorded refunds;
  null when capture/refund/currency evidence cannot establish the amount.
- totals.expected_guests: retained historical units multiplied by people_per_unit;
  unfulfilled, cancelled and refunded orders have no expected entitlement.
- totals.complimentary: server-side zero-charge order, not an inference from event mode.
- totals.products: complete aggregate purchase unit types/capacities, independent of
  item pagination. Original purchase quantities remain distinct from retained guests.
- items.data[].amount_paid_minor: the corresponding verified net line amount.
- attendees.data[].guest_number: stable rank in this purchase's ID-ordered guest list,
  independent of the selected page and of later name edits.
- attendees.data[].last_check_in_at / last_check_out_at: UTC timestamps for movements
  whose attendee_ids include this guest, scoped to the event and ticket.

Two indexed correlated movement subqueries are part of the paginated guest read;
there are no per-guest application requests or queries. Whole-purchase aggregates
stay on the server; item and guest pagination remain in place. No migration, new
endpoint, dependency, authentication scope or extra frontend request was added.

Back at your event requires a known inside state, multiple confirmed entries and
recorded check-out evidence. Missing counters/timestamps are unavailable rather than
Not yet/None yet. Missing names/emails show Not provided yet; unknown payment evidence
does not become zero. Pending/failed requests are not described as completed purchases.
Refunded items retain their original purchase descriptions and actual ticket status.

## Checks run

- Focused Prettier, ESLint and frontend diff whitespace checks: passed.
- node scripts/check-attendee-copy.mjs: passed, including neutral identity, unnamed
  guest numbering, tables, complimentary/pending copy, arrivals and existing source/error checks.
- node scripts/check-attendee-loading.mjs: passed, including failures, retries,
  request deduplication and access loss.
- npm run build: passed, 718 modules.
- PHP syntax and scoped Pint: passed.
- php artisan test --filter='AttendeesSalesReportingTest|SharedReportingTest|RegistrationAdmissionTest':
  30 passed, 1 skipped, 356 assertions. The MySQL-only query-plan check is skipped on
  SQLite. Tests use persisted checkout/registration/admission records in an isolated
  in-memory database; provider responses are faked and no live payment was performed.

## Integration and remaining limitations

Deploy the updated backend controller before the frontend. No migrations/configuration
changes are needed. Older APIs deliberately show unavailable new payment/history fields.
Ready for end-to-end testing; authenticated browser verification of the supplied sale,
responsive/print inspection and MySQL JSON-query execution remain outstanding.
The code trace does not establish the real identities/relationships of the screenshot's guests.

Self-attendance, companion relationships, company association and public registration
assignment remain unsupported by reliable records. Implementing those conditions
requires an explicitly designed data contract, not assumptions in display copy.

The authentication trace also found existing stateless Google OAuth and raw exception
messages in error redirects in AuthController. These were not changed by this copy
task; OAuth state protection and error sanitisation require a separate security review
before production sign-off.
