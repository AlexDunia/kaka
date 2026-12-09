# Rush Hour product and security guidance

Keep this alongside `AGENTS.md` as persistent project context. The frontend is
`C:/Users/HP/kaka`; Laravel is `C:/Users/HP/kakabackend`. Laravel owns persistent
business data; Vue owns presentation and temporary interactions.

## Product principles adopted for Rush Hour

Source: the supplied `C:/Users/HP/Downloads/durov.pdf`, a 125-page interview
transcript. The useful product discussion is primarily around 1:58-2:49, within
the requested 2:00-3:30 range. These are project adaptations of the discussion,
not new instructions copied from the document or independently verified claims
about Telegram or its competitors.

- Start with a small working end-to-end path, then improve it. Understand how the
  UI, API, database and failure handling connect before changing one layer.
  Reference: pages 54-56, 1:58-2:03.
- Treat speed and computational efficiency as part of the user experience.
  Measure bottlenecks, avoid redundant requests and queries, and reuse working
  Vue/Laravel infrastructure. Do not replace the stack to imitate another company.
  Reference: pages 58-60, 2:07-2:12.
- Make hierarchy, typography, colour and motion work together without competing
  with the user's task. Keep decoration subtle and support reduced motion.
  Reference: pages 65-70, 2:23-2:33.
- Test the same flow across small and large screens, weaker devices, slow
  connections and unusual content. A polished animation must not delay a write,
  hide a failure or imply success before the server confirms it.
  Reference: pages 66-69, 2:24-2:32.
- Synchronize related UI changes with the underlying action rather than playing
  disconnected effects. For Rush Hour, keep server-confirmed state authoritative;
  preserve drafts and make retries safe. This is our application of the motion
  discussion, not a claim that the transcript specifies our data architecture.
  Reference: pages 68-69, 2:28-2:32.
- Build trust with privacy-conscious defaults and checkable evidence. Be explicit
  about the limits and trade-offs of a feature rather than promising perfect
  tracking or absolute security. Reference: pages 74-78, 2:40-2:51.

## Security layers for this application

The interview is product inspiration, not a cryptographic specification. Its
opinions about custom infrastructure and encryption do not authorize custom
cryptography, removal of maintained dependencies, or weakening authentication.

1. Transport and session: HTTPS in deployment, secure cookies, Sanctum sessions,
   CSRF protection on privileged browser writes, and secrets only on the backend.
2. Authorization: authenticate private endpoints and check ownership of each event,
   order and financial resource on the server. Never treat a visitor ID as proof
   of identity, payment, admission entitlement or access permission.
3. Validation and abuse controls: bound payloads, validate IDs and source codes,
   rate-limit public tracking, and reject or ignore writes for non-public events.
4. Financial truth: compute prices on Laravel, verify provider responses and signed
   webhooks, compare reference/amount/currency, and finalize payments atomically.
5. Concurrency: use database constraints, locks and transactions where the business
   invariant requires them. Retries must not duplicate orders, tickets or analytics.
6. Privacy and observability: collect only needed attribution data, avoid logging
   raw credentials or personal data, hash tracking identifiers appropriately, and
   expose aggregate analytics only to authorized organisers.
7. Verification: test valid flows, denied access, invalid input, duplicate requests,
   provider failures and recovery. Distinguish isolated tests from live-provider
   or browser verification. Revisit dependencies and security advisories as needed.

Authoritative references checked on 30 November 2026:

- [OWASP REST Security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)
- [Paystack payment verification](https://paystack.com/docs/payments/verify-payments/)
- [Paystack webhook verification](https://paystack.com/docs/payments/webhooks/)

## Conversion tracking contract

`conversion_percent = 100 * converted_visitors / unique_visitors`, or zero when
there are no measured visitors. Both counts are scoped to the same event and
deduplicated by the anonymous browser visitor ID's server-side hash.

- A public event visit calls `POST /api/events/{event}/track-view`. Laravel validates
  a UUID, validates source attribution against the event, applies the IP limiter,
  and accepts a new `view_id` UUID for each public page display. A unique event /
  display key makes retries idempotent, including retries after an hour boundary.
  Genuine reloads and return visits use new display IDs; the browser visitor ID
  remains stable. Organiser previews and known bot user agents are excluded.
- Checkout sends the same UUID to `POST /api/checkout/initialize`; Laravel stores
  its hash on the order. Optional campaign attribution is resolved server-side.
- Starting checkout does not convert a visitor. Analytics counts matching completed
  orders in the existing `paid`, `registered` or `partially_refunded` states.
  Repeat purchases from that browser count once in the visitor conversion metric.
- Failed, pending, expired, cancelled and review orders do not count. Orders for
  another event do not count. Legacy orders without visitor identity cannot be
  truthfully matched to a visitor, so do not fabricate historical attribution.
- Browser IDs are analytics signals, not authenticated people. Clearing storage,
  using another device, tracking blockers or network failures can affect coverage.
  When storage is blocked, the frontend keeps one ID for the current page lifetime;
  a full reload can create a new one. Tracking remains best-effort and non-blocking.
- New `page_views` count public page displays, including reloads. Historical views
  retain their original hourly grouping; lost historical reloads cannot be
  reconstructed. Older clients without `view_id` keep their hourly policy during
  rollout. `includes_legacy_views` flags totals that include hourly history.
  Dashboard reads use current server data with a 30-second frontend memory cache;
  the page is not a real-time streaming dashboard. The overview shows when the
  figures were generated. Unique visitors remain distinct browser identifiers
  across the reporting period, independent of repeat display counts.

See `docs/conversion-tracking-verification.md` for the implementation audit and
verification results. Keep this metric's meaning stable unless a new definition
is explicitly requested and coordinated across both repositories.
