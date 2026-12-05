# Shared application design system

`src/design-system/tokens.json` owns the application foundation. Generate its CSS aliases with `node scripts/build-design-tokens.mjs`. The global `design-system.css` applies those tokens to public pages, public event profiles, authentication forms, creation screens, and organiser workspaces, overriding imported reference typography except for the public event-profile exception below.

The supplied `Rushhour-Design-System/index.html` documents a 32/24/20/16px heading scale, while its companion CSS/JSON still contains 22/18/17/16px. The shared application uses the documented HTML scale, as requested:

| Role | Size / line height | Font / weight |
| --- | --- | --- |
| H1 | 32 / 40px; 28 / 35px mobile | Outfit / 600 |
| H2 | 24 / 30px | Outfit / 600 |
| H3 | 20 / 25px | Outfit / 600 |
| H4 | 16 / 20px | Outfit / 600 |
| Paragraph | 14 / 22.4px | DM Sans / 400 |
| Supporting text | 12 / 18px | DM Sans / 400 |

Public pages override H1/H2/H3 to 40/30/24px, and 24/20/15px on mobile. These values are scoped to `.public-site`, so organiser tools keep the base scale above. Public H4 is 15px on mobile; paragraph sizes stay the same. Both the registry and generated CSS declare the public sizes, and the consuming rules include explicit fallbacks to avoid accidentally reverting to browser-default heading sizes.

Shared heading-to-paragraph spacing is controlled by `rhythm.heading-gap`: headings have 16px below them across the application. Direct heading/paragraph pairs, including reference pages, use this token with no additional paragraph top margin. Paragraphs retain 24px below them; major sections use 72px on desktop and 56px on mobile; card padding is 40/28px and card gaps are 32/24px. Page rails are 88% with a 1440px cap, and 80% on mobile. These relationships are named tokens so future adjustments update the application together. Diagram artwork and compact metadata retain their own appropriate supporting roles.

`usesPublicShell()` routes landing, discovery, About us, event profiles, authentication, contact, blog, and other public pages through the same `PublicSite` component. The shared header starts at the brand and includes links and account controls. The audience ticker belongs only to Home. On event profiles, the v31 interaction hides the brand header when the event navigation anchor reaches the header; event tabs then pin to the top. Scrolling back restores the brand header. Organiser tools and ticket selection retain their task-specific shells.

The public loader follows the destination page rather than the login state: a stored session no longer suppresses branding on a public page. Fresh loads and forward public navigation show the writing animation; browser Back, same-page changes, and protected tools skip it. Reduced-motion preferences skip animation delays.

The event profile hero uses a light surface, the public H1, date and venue metadata, and an unshaded cover. A failed or absent cover shows an explicit unavailable state, with the image state resetting when the URL changes. The Home ticker measures and clips its repeated groups within its own component. Related-event cards change only their shadow on hover; no pink overlay, border, or movement is introduced. Keyboard focus remains visible.

Verify with `node --test scripts/check-public-site.mjs scripts/check-event-profile.mjs`, `node scripts/check-design-system.mjs`, and `npm run build`. Browser verification remains unavailable because the browser access host cannot connect.

## Public mobile heading scale

At widths up to 768px, and on coarse-pointer touch screens up to 1000px, public H1/H2/H3/H4 use 24/20/15/15px. The named `public-h1-mobile` through `public-h4-mobile` tokens own this scale. It applies to all public-page shells, including event profiles, browsing, authentication, ticket selection, and checkout, whether or not a visitor is signed in. It does not apply to organiser dashboards or event creation.

Keep the homepage hero unchanged: its H1 retains the existing 34px shared size through `public-home-hero-h1-mobile`. Exclude all headings inside `.public-site--home .hero` from the mobile heading overrides. Change only font size; retain fonts, weights, line heights, spacing, colours, and behavior. New public mobile headings must use this shared scale rather than larger page-specific sizes.

## Public event-profile exception

The public event detail/About experience, including unauthenticated visitors, owns its typography and scroll interaction. `Rushhour_Ticket_v31_Event_Profile.html` is authoritative for these details; shared application paragraph and control font rules must not override descendants of `.event-profile`. Desktop headings retain the reference typography; mobile headings follow the public mobile scale above. The same viewer page stays consistent when an organiser is signed in. Organiser workspaces and other pages continue to use the shared system.

Use the existing v31 cascade in `src/styles/event-profile-reference.css`: DM Sans body text and tabs, Outfit headings, reference desktop font sizes, weights, line heights and letter spacing; apply the shared public heading sizes on mobile. Keep event data, flyer sizing, layout, and business behaviour intact. `design-system.css` scopes compatibility fixes for the public shell without replacing the reference typography.

Each tab is its own relative positioning container. Only the active tab has a short pink underline beneath its label; no pink line spans the header. Inactive tabs use the reference muted grey, with full opacity and no blur. The opaque section bar replaces the brand header when the always-present event navigation anchor reaches the public header, using one animation-frame scroll handler and the reference transition. Scrolling back restores the brand header; reduced motion disables transitions. Do not add backdrop blur or independent competing scroll handlers.

Mobile event profiles use `event-profile-mobile.css`: a full-width cover at 78svh (78vh fallback), centred crop, square edges and circular back/share/save controls. The site masthead is omitted on this screen; the event section navigation sticks at the top with account controls. Event content rails are 85% on desktop and 80% on mobile. The mobile layout applies through 768px and to coarse-pointer touch screens through 1000px, including phone landscape. Cover actions have 44px touch targets; purchase buttons wrap and grow, with safe-area padding. Desktop hero presentation is retained.

## Header-integrated section navigation

Promotions and Discounts define the shared tab pattern for authenticated event
workspaces. Apply it to Attendees, Door check-in, My earnings, and Settings;
Overview has no tab bar. Keep the existing tab labels, routing, filters, panels,
permissions, and data contracts.

- Start every tab-led page 16px below the global header on desktop and 12px
  on mobile, using `--rh-workspace-tabs-top-gap`. Wrap each strip in
  `rh-promotion-header` (also `rh-workspace-tab-header` outside Promotions).
  The wrapper owns 32px of bottom padding on desktop and 24px on mobile through
  `--rh-workspace-tabs-content-gap`; the strip itself has zero vertical margin.
  Keep wrapper padding outside the strip background. This prevents page-specific
  margins and margin collapse from changing the gap before content or skeletons.
- Use `rh-tabbar rh-hero-tabs rh-workspace-tabs` for standalone tab strips and
  `rh-tab` on each control. All screens use the same header wrapper. The
  shared strip is one neutral subtle surface at 32% opacity, with an 8px radius
  and a 1px bottom separator at 3% text-colour opacity. It extends 16px beyond
  each page rail; labels stay aligned with the content. Do not add individual
  tab cards, boxes, footer path messages, or additional navigation overlays.
- Keep 32px between options on desktop and 24px on mobile. Labels use DM Sans
  at 13px (body size minus 1px), 1.5 line height: inactive regular, selected
  black/action colour and medium weight. The strip is 48px tall, with 12px
  vertical control padding and an 8px emoji-to-label gap. Each
  control has a touch target of at least 44px.
- Use one 1px pink underline covering the full selected control, including emoji
  and text. `useSlidingWorkspaceTabs` measures its position and width. It glides
  for 280ms with `cubic-bezier(0.22, 0.61, 0.36, 1)`, without overshoot or flashing.
- Use `WorkspaceTabEmoji` for stable artwork: 18px desktop and 20px mobile, without
  image entrance fades or remounting on selection. Only the selected emoji's
  wrapper lifts 6px and settles within 500ms, repeating every five seconds.
  Selecting the already-active tab restarts its bounce without reloading data.
- Keep the tab bar and both active/inactive emoji images mounted while switching
  tabs. Show skeletons only in the changing content. Preserve keyboard arrows,
  Home/End, visible focus, tab/tabpanel relationships, and normal browser history.
  Reduced motion disables the underline transition, emoji bounce, and guided
  navigation delays.
- Overview links retain the cancellable guided navigation flow, with 220ms
  pauses and readiness checks. Tab selection uses the same moving underline;
  do not add click pulses, borders around controls, or floating path messages.

Implementation lives in `src/styles/hero-tabs.css`,
`src/styles/authenticated-layout.css`, `src/assets/event-workspace/shell.css`,
`WorkspaceTabEmoji.vue`, and `useSlidingWorkspaceTabs.js`. Keep new workspace
screen implementations on these shared rules rather than copying page-specific
spacing or motion values.

Promotion blends the subtle neutral surface with the existing soft info and brand
colours for a light cool-grey/lilac hero. Use dark copy and brand pink for the
“more guests” highlight. Its primary “How it works” action uses a dark fill with
white text; the sharing action uses a transparent surface and neutral outline.
Discounts retains the light grey hero surface and dark primary action.

## Authenticated emoji coverage

### Workspace card headings

`src/styles/workspace-card-headings.css` owns card headings through
`rh-card-heading`. Do not add page-specific title margins or unequal header
padding. The shared resets intentionally outrank the global typography margins.

| Relationship | Shared value |
| --- | --- |
| Header top and bottom padding | 24px each, including mobile |
| Title to description | 8px |
| Title | H3 token, semibold, 1.25 line height |
| Description | Supporting-text token, 1.5 line height |
| Title group to actions | 16px, wrapping on small screens |
| Surface and divider | Subtle surface at 55%; border at 65% |

Titles and descriptions have zero external margins inside the header. Heading
icons align with the title and use one 8px gap. Header background, title group,
actions and divider form one region; the card body owns its own content spacing.

Use `rh-card-heading--stacked` when a title and description are direct children.
Use `rh-card-heading--inset` in a padded card: the shared rule removes the card's
top padding, extends the header to its edges and retains the body's existing
horizontal inset. `--rh-card-heading-inset` records that existing inset and its
responsive values. Flush table/card headers keep their existing horizontal
padding. Use `rh-card-heading--plain` for section headings outside a card and
nested groups within an existing card, without another background band.

Coverage includes Overview panels, event activity, attendee and guest details,
purchase items/history, discounts and discount guests, sharing, earnings and
payouts, check-in and staff cards, settings and message cards. Hero titles,
compact metric labels, event-name content and dialog headings have separate
roles and do not receive card-header bands. Public pages stay unchanged.

Verify with `node scripts/check-card-headings.mjs`, the relevant workspace
regression checks and the production build. Browser appearance still requires
visual review when browser access is available.

Consumers: `WorkspaceOverview`, `WorkspaceEvents`, `WorkspaceAttendees`,
`WorkspaceGuestCard`, `WorkspaceDiscountCodes`, `WorkspaceDiscountDetails`,
`WorkspaceDiscountGuests`, `WorkspacePromote`, `WorkspaceDoorCheckin`,
`WorkspaceEarnings`, `WorkspaceEarningsPayouts`, `WorkspaceFinancialRecords`,
`WorkspaceEventLifecycle`, `WorkspaceEventPreview` and `WorkspaceViews`.
The stylesheet is imported once in `src/main.js`. No API, database or backend
integration change is required.

Verification on 2 December 2026: `node scripts/check-card-headings.mjs` passed
for 49 header groups in 15 components and compared header/body insets at seven
viewport widths. `node scripts/check-sales-chart.mjs`,
`node scripts/check-discount-table.mjs`, `node scripts/check-door-workspace.mjs`,
`node scripts/check-attendee-copy.mjs`, `node scripts/check-design-system.mjs`,
targeted ESLint on the 15 consumers and `src/main.js`, `npm.cmd run build`
(704 modules), and `git diff --check` passed. Parallel SSR checks reported
non-fatal HMR port collisions; their assertions completed successfully.
Ready for end-to-end review; browser screenshots and visual alignment checks
remain pending because browser access was declined earlier in the session.

Use `AuthenticatedEmoji.vue` for new authenticated tab labels, summary-card labels
and section headings. It uses the existing `/icons/3d/` assets, decorative empty
alt text and shared 20px desktop / 28px mobile sizing. Match the meaning: ticket
for tickets, document for purchases, discount for offers, link for social sources,
people for guests, door for arrival, wallet for money, and security for access.
Retain existing emojis instead of adding a second one. Back arrows and functional
formatting controls keep their normal SVGs. Labels, typography, routes, API calls
and data remain unchanged. Existing delayed emoji entrance and reduced-motion
rules apply; printed records do not animate.

Coverage includes Attendees source tabs/cards and purchase/history details,
settings tabs and their forms, earnings/payouts/refunds, check-in/entrances,
overview, event lists and preview, messages, notifications, creation steps,
buyer tickets/order pages and journal summaries. Settings, earnings and check-in
tabs retain their keyboard controls. Hidden free-event discount tabs stay hidden.

Files updated: new `src/components/AuthenticatedEmoji.vue`; workspace components
`WorkspaceAttendees`, `WorkspaceDoorCheckin`, `WorkspaceEarnings`,
`WorkspaceEarningsPayouts`, `WorkspaceEditor`, `WorkspaceEventLifecycle`,
`WorkspaceEventPreview`, `WorkspaceEvents`, `WorkspaceFinancialRecords`,
`WorkspaceNotifications`, `WorkspaceOverview`, `WorkspacePromote`, `WorkspaceSupport`
and `WorkspaceViews`; pages `CreateEvent.vue`, `TransactionHistory.vue`,
`PaymentSuccess.vue`, `Trolio.vue`; `src/styles/authenticated-layout.css`.
No migration, API changes or backend integration steps are required.

Verification: targeted ESLint, `check-discount-form.mjs`,
`check-attendee-loading.mjs`, `check-booking-navigation.mjs`,
`check-sales-chart.mjs`, `check-sharing-success.mjs`, `check-design-system.mjs`
and the production build passed. Ready for end-to-end testing; browser visual
review remains pending.

## Popup motion

Sharing-link success uses the compact `social-links` variant of
`EventPublishedDialog.vue`: white surface, shared border/radius/shadow, 40px
desktop padding and 28px mobile side/bottom padding. Use the existing 3D link
emoji with a restrained 4px float; reduced motion disables it. Use the standard
22px Outfit heading and 14px DM Sans copy/buttons, sentence case, and no italic
headline or event-cover artwork. Keep copy, download and view-link actions working.
This presentation change requires no API or database changes. Verification:
targeted ESLint, `node scripts/check-sharing-success.mjs`, and `npm.cmd run build`.
Browser visual review remains pending.

All pop-ups use `src/styles/popup-motion.css`, imported once in `src/main.js`.
The shared motion tokens in `src/design-system/tokens.json` set a 280ms entrance,
180ms exit, 12px lift, and 0.965 initial scale. The entrance eases gently into place;
the exit is quicker. Do not add separate per-component animation timings.

Native `<dialog>` elements and native popovers inherit this automatically, including
teleported search, sharing, notifications, discounts, support, bank, and schedule dialogs.
CSS starting styles and discrete display/overlay transitions keep the closing surface
visible through its exit without delaying application state or changing focus handling.
Browsers without discrete-transition support retain their native closing behaviour.

For a conditional Vue menu or overlay, wrap the conditional root in
`<Transition name="rh-popup">`. Keep the existing close handlers and keyboard controls.
Mark full-screen dimming layers with `data-popup-overlay` and their direct content panel
with `data-popup-panel`; only the panel lifts and scales, while the backdrop fades in place.
Do not animate the page underneath. Keep existing layout, colours, and typography.

`prefers-reduced-motion: reduce` removes popup movement and transition delays across
native dialogs, Vue overlays, menus, and toasts. Confirmation and pending states stay visible.

## Event cards

Use `src/styles/event-cards.css` for event listings, related events, and event previews.
The `event-card` tokens set a 320px maximum width, 1.9 cover aspect ratio, 4px corners,
and a 700 price weight. Keep prices, including Free, bold and easy to find.
Use three columns on desktop, two on tablets, and one on small phones. Cards shrink
within the shared page rails and keep the same maximum width in every context.
Do not add page-specific card dimensions or rounding. Keep titles and metadata at
the existing compact type sizes, with a consistent inset and spacing.

### Mobile discovery cards

At 760px and below, the Find events grid uses two equal columns across the 80% page
rail. Cards fill their column, with 12px between columns and 32px between rows.
Mobile event names use 16px text at regular (400) weight and 1.25 line height; desktop names use 18px. Prices use the brand pink and retain their bold weight.
Show four events first, then reveal four more with Show more; keep server pagination.
Desktop discovery cards fill four equal columns, with 24px between columns and 48px
between rows. The discovery grid has 16px top and bottom padding at all sizes.
Related category choices share one expandable tile;
each choice keeps its original database category filter.

Mobile discovery cards use a soft all-around shadow plus a lower shadow without a border, with 8px top and side,
and 12px bottom content padding. Mobile covers use a 2:1 ratio. Date badges use
16px days and 9px months; category and event details use quiet 11px text. Keep the
price bold and pink. A brief 0.99 scale gives touch feedback, disabled for reduced motion. On mobile, categories scroll three at a time with 80px artwork; the event filter
uses a labeled 44px category select with 12px text, without horizontal scrolling. The mobile public header uses 44px search, cart, and menu controls; search
is icon-only, the cart uses the same 3D cart as desktop, and account access sits inside the menu.
Header rails are 90% on mobile to fit the controls; event content stays at 80%.

Search controls use outline close, dropdown chevron, and forward arrow icons; retain
3D search artwork. Explore events uses the public H3 size (24px desktop, 15px mobile)
at medium weight, with a 24px gap before filters; omit the event count.
Category chips use small text, medium weight, control corners, and token spacing.

Mobile cards have a 4px surface inset around the cover and a two-layer shadow
(0 0 8px at 8%, 0 4px 12px at 7%) so all four edges remain visible. Below 375px,
use one fluid column with 24px row gaps; from 375px through 760px, retain two columns.
Keep the 80% content rail, readable text, natural wrapping, and identical card styling
in both layouts. Cover sizing includes a fallback for browsers without aspect-ratio.

On mobile (up to 760px), category tiles form one horizontally scrollable row showing
three tiles, with previous/next controls on the right of the heading. Controls disable
at the corresponding end and respect reduced motion. Desktop category tiles keep their original
wrapped grid layout. The mobile event dropdown says All event categories; its accessible
label is Filter events by category, without a separate visible label.

## Organiser tabs and mobile headings

All organiser tablists use black selected text at semibold weight (600) and a 1px pink underline. Unselected labels use medium weight (500). Tabs size to their full content with 4px
horizontal padding so the underline covers the icon and label without clipping; use 16px icons and
an 8px icon gap. Keep 44px minimum tap height and keyboard behavior.
Mobile organiser H1/H2/H3 reuse the public mobile 24/20/15px scale. Intro paragraphs
use small (12px) text; summary values and labels retain their existing sizing.
Hide/show amount controls use outline eye and eye-off symbols with their existing labels.

Organiser tab rows use 24px between tabs and 32px below the row before content,
on both desktop and mobile. Keep the underline aligned to the label and icon.

Desktop discovery cards have a soft all-around resting shadow, a 4px surface inset,
and 16px bottom content padding. Hover and keyboard focus deepen the shadow without
moving the card or changing its border. Use 56px between desktop rows and 24px above
and below the grid. Reduced motion removes the shadow transition.

Public header cart and menu controls use the saved 3D artwork on every screen; menu
open and close states remain distinct app symbols. Search-popup close, dropdown and
forward controls remain outline icons. Mobile popup inputs keep a 44px tap height,
regular text, compact token spacing, and an in-field search placeholder.
No-event results show a 64px 3D search icon with a gentle 8px float and 5-degree sway;
reduced motion stops it. The popup city field accepts any city supported by the
existing exact-city API filter, offers the existing four city suggestions, and leaves
location optional. It does not infer a current location or claim live place suggestions.

Mobile header artwork uses 18px search and 21px cart/menu icons, retaining 44px tap
areas and 8px between controls (4px below 360px).

## Event Overview surfaces

The event summary defines the shared Overview material: pale grey heading bands,
a low-opacity body tint, and translucent glass cards with a diagonal white reflection,
20px backdrop blur, a 12% ink outline (18% at 760px and below, including hover), and a soft shadow. Reuse the
`--overview-*` surface tokens in `src/assets/event-workspace/overview.css` for weekly
sales, ticket types, buyer sources, and buyer insights. Keep each section's content and purpose. Ticket-type cards form two columns on desktop and one on mobile. Summary values use the shared 20px metric token.
Summary values use medium weight and 8px vertical padding. The weekly total is a solid black card with a 32px bold white number and semibold white label, including on hover. Other values keep their ink colour on hover.

## Inner section margin

“Inner section margin” means the breathing room between repeated items inside
one card or section, such as discount-code rows or sharing-link rows. Use the
existing `rhythm.group-gap` token (32px), rather than the larger page-section
gap. In tables, apply half that value as vertical padding on each side of a row
(16px above and 16px below); keep the separators and horizontal padding intact.
This spacing belongs between items, not between an item's label, bar, and count.
Weekly discount-code and sharing-link rows use the roomier 20px space token
above and below each item, on both the label and progress/count cells.

## Organiser summary values

### Event money values

Use `MoneyAmount.vue` for event monetary figures. Format minor-unit amounts with
`formatMoneyMinor(value, currency, { fractionDigits: 2 })`: show the complete
grouped figure, never K/M abbreviations, and keep the actual two fractional digits.
The decimal separator and kobo/cents use 65% of the main figure's size, sharing
its baseline. Currency symbols, grouping, negative signs, and existing currencies
stay intact. Preserve “Free”, unknown values, and hidden-amount placeholders.

Set `fit` on summary amounts. The normal heading size is the maximum; the shared
component measures the available width and reduces the figure only when needed,
then restores its normal size when more space becomes available. Do not truncate,
wrap, or abbreviate financial summary figures. The complete formatted amount is
available to assistive technology. Inline prices and receipt details keep their
surrounding text size. Do not change stored prices or financial calculations.

Use `--ds-size-metric` (20px) for summary values across Overview, Attendees,
Promotions & discounts, Door check-in, My earnings, and Settings. The shared
rule in `src/styles/authenticated-layout.css` also covers the event list and
summary detail screens, at every breakpoint. Keep navigation labels, page and
section headings, helper text, tables, and form fields on their existing scales.
Settings inherits this default when it presents summary cards.

Overview surface ownership: `src/assets/event-workspace/overview.css` owns section
shells, heading bands, body tints, and individual glass cards. Weekly sales cards,
ticket rows, source rows, conversion facts, and buyer insights share the summary's
material tokens, 12% outline, and soft shadows. Component styles retain layout and
typography; do not reintroduce separate background or shadow recipes per section.

Tab loading boundaries: once an event shell is available, keep tab controls and
stable headings visible on Attendees, Door check-in, Earnings, Settings, and
Promotions & discounts. Load only the dependent body. Initial data reads must not
put creation buttons into a submitting state. Use the header-integrated section navigation specification above for shared tab styling.

Weekly Overview attribution rows keep their counts below the progress bars. Limited
codes show period orders against the saved `usage_limit` (for example, ?43 / 100 orders?); codes without a usable limit show just the order count. A limited
code bar measures period orders divided by its limit; unlimited code bars compare
with the largest displayed order count. Sharing-link bars measure tickets or free
places against the period total and retain their existing units. The unfilled
track uses a 10% ink tint. Never invent a link capacity or discount limit.


Workspace tabs stay beneath the dynamic header after their original position scrolls
past it. Use the existing `.rh-promotion-header` wrapper and `role="tablist"`;
`usePinnedWorkspaceTabs` supplies the shared behavior. The pinned surface spans the
dynamic header, while controls retain their content rail, typography and motion.
Add 8px above and 16px below the pinned strip. Content entrance animations must
finish with `transform: none` so pinned controls remain relative to the viewport. Reserve its original space to avoid
layout jumps; preserve the original controls and keyboard focus. Release on page
changes or unmount, and recalculate placement when the viewport or header resizes.

The pinned tab backdrop is opaque from the viewport top through the bottom of the
strip, underneath the dynamic header. This closes any transient gap during upward
scrolling; body content must never show between the two headers. Pinned tab
ancestors must not fade or transform while the controls are pinned.
