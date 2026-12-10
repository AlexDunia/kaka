# Static preview handoff

The login now has **Continue with static** below **Continue with Google**. It opens the existing application with a local data transport and sample paid, free, draft, and past events. Screen and style changes remain shared with the database-backed application.

## Using it on your phone

1. Restart the frontend from `C:/Users/HP/kaka` with `npm.cmd run dev:phone`.
2. Connect the phone and computer to the same Wi-Fi network.
3. Open `http://<computer-LAN-IPv4-address>:5174/login` on the phone. The Vite terminal prints its Network address. Use the computer's address, rather than `localhost`.
4. Choose **Continue with static**. Laravel and the database can remain stopped.
5. Open the account menu to reset sample data or **Exit static mode**. Google and email login continue using Laravel after exiting.

The frontend server must remain available. This is a browser-local preview, not an installed offline app. Each browser/origin has its own data; phone changes do not appear on the computer. Changing the host/IP/port creates a different browser storage origin. Camera scanning may require HTTPS; manual ticket-code entry remains available.

## Verified problems and implementation

- Login and protected navigation previously required a verified Laravel session. Static mode now obtains a synthetic profile only through its local transport.
- API response shapes differ between public events, editing, dashboard reports, and operational lists. The local adapter supplies their existing shapes, including pagination and editor versions.
- Startup removes an older prototype's `rushhour:static` keys. This implementation uses the separate `rushhour:preview:v1:` namespace, which survives that cleanup.
- Local cart, checkout recovery, visitor identifiers, and notes are separated from normal-mode storage. Entering/exiting reloads the application to clear shared in-memory caches. The selected transport stays fixed for an open tab, preventing a preview tab from silently issuing real requests after another tab exits.
- Unsupported API requests fail locally, without a network fallback. Static CSRF requests are skipped. Checkout completes locally and does not preload Paystack. Contact submissions remain local.
- Event creation/editing/publishing, attendees, purchases, checkout, free registration, discounts, share links, promoters, entrances, check-in/history, refunds, payout-account previews, notifications, exports, message drafts, and arrival-alert preferences have local data handling.
- Existing Overview guided navigation is reused without changes.

## Files added

- `src/demo/mode.js`: mode selection, exit, and storage namespace.
- `src/demo/data.js`: fictional fixtures, event projections, orders, and preview metrics.
- `src/demo/adapter.js`: local request handling, persistence, validation, retries, and reset.
- `src/components/StaticPreviewBar.vue`: reset and exit controls in the account menu.
- `public/images/static-event-cover.svg`: bundled sample artwork.
- `scripts/check-static-mode.mjs`: isolated transport and persistence checks.
- `scripts/check-static-screens.mjs`: shared Vue component server-render checks.
- `docs/static-preview.md`: this handoff.

## Existing files changed

- `package.json`: `dev:phone` and `check:static` commands.
- `src/components/AccountMenu.vue`: preview controls inside the existing account menu.
- `src/api/axios.js`: static transport selection and CSRF handling.
- `src/components/LoginForm.vue`: static entry button and storage error.
- `src/router/index.js`: exiting preview before real authentication screens.
- `src/stores/auth.js`: preserve normal-mode storage and local preview logout.
- `src/stores/cart.js`, `src/utils/checkoutStorage.js`: isolated, persistent preview cart and checkout state.
- `src/services/eventViewService.js`: isolated preview visitor identifier.
- `src/pages/Checkout.vue`: skip Paystack preload in static mode.
- `src/pages/ContactPage.vue`: local contact submissions in static mode.
- `src/pages/Trolio.vue`: isolated preview notes.
- `src/components/event-workspace/WorkspaceViews.vue`: persistent local message drafts.
- `src/components/event-workspace/liveAttendeesModel.js`: local arrival preferences.
- `src/components/event-workspace/financialModel.js`: local refund retry identifiers that work on phone HTTP origins without Web Crypto's secure-context digest API.

Pre-existing changes to Overview source, styles, and its check script were preserved.

## Database and API integration

No database migrations, Laravel changes, public API additions, or API contract changes are required. No backend repository integration step is needed. Normal mode retains its session API, CSRF checks, and backend authorization. Deploy the frontend through the existing build process if the button is needed on a hosted frontend; normal login there still requires its existing backend setup.

## Verification and limits

Executed successfully:

- `npm.cmd run check:static`: local transport checks and 11 Vue component server renders. Checks cover response shapes, startup cleanup, editor conflicts, invalid input, unknown resources, pagination, checkout/registration retries, admission retries, discounts, promoters, sharing, refunds, notifications, payout previews, CSV export, local preferences, storage corruption/quota errors, and blocked network fallthrough.
- `node scripts/check-auth-persistence.mjs`: existing real-session regression checks passed.
- `node scripts/check-auth-destinations.mjs`: existing safe login destination checks passed.
- Targeted `npx.cmd eslint` across all changed JavaScript/Vue files and both new check scripts: passed.
- `npm.cmd run build`: production build passed.

Chrome automation returned `Computer Use was not approved to use Google Chrome`; visual browser/phone testing was not performed. The Vue render checks are not a replacement for device testing. Ready for manual end-to-end testing on the phone using the steps above.

The preview simulates financial/provider outcomes. It does not prove real payment, email, banking, server authorization, or production concurrency behavior. Existing unfinished product actions remain unfinished; for example, real email delivery and account recovery require their normal infrastructure. Unknown local actions show an error instead of reaching Laravel. Browser quota limits apply, especially to uploaded images, and the preview does not provide database-grade cross-tab transactions or synchronization.
