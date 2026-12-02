# Discount guests and purchase records

Verified on 30 November 2026.

## Cause

The attendee interface explicitly rejected source filtering, and its Laravel list endpoints did not filter discount redemptions or social sources. The database already held the relationships needed. No migration or data repair was necessary.

## Implemented

- Attendee and purchase lists filter completed discount redemptions and social sources on the server. Search, pagination and guest exports retain those filters. Unpaid reservations do not become discount guests.
- Discount details show the offer, creator and copy control together, followed by booking usage, paginated guests and setup details. Each guest opens the same purchase view used by Attendees.
- Purchase details load by public reference independently of the list page. Ticket items and guests have separate bounded pagination. Opening a specific guest finds their page. Financial totals and returned records belong to the selected event, including orders spanning multiple events.
- Event permissions, validated filters, historical discount snapshots and private ticket credentials remain protected. Stale frontend responses cannot overwrite another booking; errors support retry and access loss clears private records.
- Removed the duplicate sidebar destination. Promote contains Promotions and Discounts; existing discount URLs still work. Discount details use the existing header back arrow. Purchase and guest copy uses the project voice and existing emoji assets.

## Files

Frontend: `EventWorkspace.vue`, `WorkspaceViews.vue`, `WorkspacePromotionTabs.vue`, `WorkspaceDiscountCodes.vue`, `WorkspaceDiscountDetails.vue`, new `WorkspaceDiscountGuests.vue`, `WorkspaceAttendees.vue`, `WorkspaceGuestCard.vue`, `liveAttendeesModel.js`, `discountRoutes.js`, `eventOperationsService.js`, `authenticated-layout.css`, `check-attendee-loading.mjs`, `check-discount-form.mjs`.

Backend: `app/Http/Controllers/Api/EventOperationsController.php`, `app/Http/Controllers/Api/EventDiscountController.php`, `routes/api.php`, new `tests/Feature/AttendeeSourcesTest.php`.

## API and integration

Deploy the coordinated frontend and backend changes together. No database migration is required. If production caches routes, rebuild the route cache through the existing deployment process.

Existing `GET /api/event-operations/{event}/attendees`, `/purchases` and `/attendees/export` accept `source=discount|social|all`, event-scoped `discount_id`, `code`, and `channel`, alongside existing search and pagination. The discounts index accepts an optional exact `code` for deep links.

New authenticated `GET /api/event-operations/{event}/purchases/{publicId}` returns `data.order`, event-scoped `data.totals` in minor currency units, completed `data.discount`, and paginated `data.items` / `data.attendees`. Parameters: `page`, `item_page`, and optional `attendee_id` to locate a guest page. No additional service, configuration or package is needed.

## Verification

- Laravel regression suite: `AttendeeSourcesTest`, `DemoEventTest`, `DashboardAnalyticsTest`, `CommercePaymentLifecycleTest`, `RegistrationAdmissionTest`, `PromotionMessagingTest`, `EventLifecycleIntegrityTest`: **97 tests, 849 assertions, one skipped** (existing MySQL-specific query-plan check on SQLite).
- Laravel Pint `--test` on the four changed backend files: passed.
- Targeted ESLint on changed frontend components, model, service and routes: passed.
- `node scripts/check-attendee-loading.mjs`: passed, including filter replacement/pagination, authoritative net totals, stale detail responses, error recovery, refresh and access loss.
- `node scripts/check-discount-form.mjs`: passed, including canonical navigation, purchase navigation preservation, save validation, failures and retry.
- `node scripts/check-checkin-overview-sync.mjs`: passed.
- `npm.cmd run build`: passed, 700 modules.
- Read-only authenticated API audit of existing sample event 31: **5 discount guests**, **3 purchase items**, and a sample booking with **2 guests**, gross **NGN10,000**, discount **NGN1,000**, paid **NGN9,000**, code `SAMPLE10`. No existing records were changed.

## Remaining verification

Ready for end-to-end testing. Browser visual verification was not performed. Check desktop and mobile: Promote → Discounts → offer → View booking → guest history → back to Discounts; also check Attendees source tabs, pagination and filtered export. Anonymous visitors are not named attendees: these lists show guests from completed bookings. Historical fully refunded bookings remain available in purchase details; active guest lists exclude fully refunded orders.

## Header navigation follow-up

Removed the duplicate back links from the purchase hero, guest history and sticky guest switcher. Single-guest bookings no longer show the sticky character switcher. Multiple guests on the current page retain their switcher. The main header now shows Purchase details, Registration details, Guest details or Guest visits and uses the existing small SVG arrow/circle. Return destinations preserve discount and door-entry context.

Files: `EventWorkspace.vue`, `WorkspaceAttendees.vue`, `EventDoor.vue`, `authenticated-layout.css`, new `bookingNavigation.js` and `scripts/check-booking-navigation.mjs`. No API or database changes; no backend integration steps. Targeted ESLint, `check-booking-navigation.mjs`, `check-attendee-loading.mjs` and the production build passed. Browser visual verification remains pending; ready for end-to-end testing.

## Discount dialog and attendee attribution — 2 December 2026

The discount editor now opens as a native modal dialog over the discount list, with named sections, the existing event creation field styling, initial focus, Escape dismissal, focus restoration and background scroll locking. Closing is blocked during a save. Failed saves preserve the draft; successful writes still go through Laravel.

Attendees has a dedicated discount-code or social-link column in the corresponding source tab. Its selector loads event-scoped, paginated choices from Laravel rather than deriving choices from the visible purchases. Unavailable codes remain selectable for historical reporting, with muted styling and explicit status text. Social links have no pause state in the existing schema; no state is invented for them. Search, selected code/link, pagination and guest export retain the existing server filters.

New authenticated API: `GET /api/event-operations/{event}/purchase-sources?kind=discount|social&page=1`, restricted to the event's attendee permission, returns at most 50 choices per page. Discount choices include availability status. The existing purchases response adds `data[].attribution.discount` (code, creator and whether the creator is historical) and `data[].attribution.social` (source code and label). Two bounded lookups enrich each purchases page. All fields are event scoped; pending orders do not acquire completed attribution.

Future discount snapshots preserve the creator name alongside the code. Legacy snapshots retain their original code and label a fallback creator as “Current creator”; historical names are not fabricated. No migration or repair of existing records is required.

Frontend files: `WorkspaceDiscountForm.vue`, `WorkspaceViews.vue`, `WorkspaceAttendees.vue`, `liveAttendeesModel.js`, `eventOperationsService.js`; regression scripts: `check-discount-form.mjs`, `check-attendee-copy.mjs`, `check-attendee-loading.mjs`. Backend files: `EventOperationsController.php`, `DiscountService.php`, `routes/api.php`, `AttendeeSourcesTest.php`.

Backend verification: `php artisan test --filter='AttendeeSourcesTest|PromotionMessagingTest|CommercePaymentLifecycleTest'` passed **54 tests, 340 assertions** on the isolated SQLite database. Targeted Pint passed. Frontend regression checks cover attribution, dialog structure and save behavior, source pagination, stale responses, failures and retries.

Integration: deploy both repositories together. Rebuild Laravel's route cache if used by the deployment. No migration, new package or environment setting is needed. Ready for end-to-end review; browser appearance, native dialog keyboard behavior and narrow-screen layout still need visual verification.
