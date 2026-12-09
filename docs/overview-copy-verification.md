# Overview copy and data audit

## Implemented

The Overview and weekly snapshot retain their styles, icons and progress bars.
Summary values use number-only presentation, personal copy and singular/plural wording.
All time removes weekly comparisons. Selected weeks use their own counts and preceding
week where available; absent comparison data is labelled unavailable.
Ticket-type links open the existing editor's Ticket types tab through guided navigation.
Missing numeric values are no longer formatted as zero in Overview.

## Source trace

`src/services/dashboardService.js` reads the existing authenticated
`/dashboard/events/{event}/overview` and `/sales-week?week=...` endpoints.
`app/Http/Controllers/Api/DashboardController.php` in kakabackend authorizes event
updates and validates selected weeks. `DashboardAnalyticsService` provides event
metadata from the event and address, inventory from ticket types and InventoryService
commitments, and sales periods from order items joined to orders in the event timezone.
Tables are product units, separate from admissions covered.

Revenue now uses existing `metrics.by_currency` charged amounts less recorded refunds
for the reporting currency, supplied by EventMetricsService. Missing payment/refund
evidence displays unavailable. This is ticket revenue after refunds, before fees,
not a payout balance. No orders can display the API's confirmed zero total.

Traffic counts event-scoped hourly browser views and distinct visitor hashes; conversion
matches those hashes to completed orders for the same event. It is not unique people.
Conversion is not displayed when the visitor denominator is absent or zero.

## Backend limitations and integration work

No backend files, endpoints or migrations were changed. Before release:

1. In `DashboardAnalyticsService::salesWeek`, return the actual discount `name` and
   lifetime `remaining_uses`, calculated with the existing discount redemption/limit
   rules, including applicable held uses. Weekly order counts cannot establish this.
   The frontend currently labels finite-code uses left unavailable; null usage limits
   display unlimited. It accepts `remaining_uses` when supplied.
2. Reconcile `salesTimeline`, `salesWeek`, `sourceBreakdown` and buyer calculations
   with refund rules. Their shared paid-event query includes refunded orders and
   sums original quantities. These are historical purchase units, not necessarily
   current unrefunded inventory units. Do not substitute attendees or buyers.
3. Sales-week sources omit source identifiers and can include unattributed orders
   labelled "Source not recorded". Return source identity and distinguish real sharing
   links from unattributed sales before claiming every row represents a link.
4. Sales-week responses limit discount/source rows to five; the frontend retains its
   existing four-row preview. They cannot list every configured code/link. The overview
   daily history is capped at 1,095 days; its earliest partial week cannot support a
   complete comparison. Lifetime discount names/usages and refund-correct period
   counts must be supplied by Laravel, rather than fetched per card or invented.

## Verification

- Focused ESLint: passed.
- Production build: passed (715 modules).
- `node scripts/check-overview-copy.mjs`: passed SSR checks for comparisons, all time,
  missing values, zero, unlimited/finite discount limits, errors and ticket-tab routing.
- `node scripts/check-overview-navigation.mjs`: core navigation checks passed, but the
  integration harness failed because its matchMedia stub lacks addEventListener.
- Live database, authenticated browser, authorization, concurrency and payment-provider
  tests were not run. Test fixtures are isolated rendering inputs, not product data.

Ready for frontend review and end-to-end testing, but not production sign-off until
the backend reporting limitations above are resolved and tested with actual orders.
