# Recurring event schedule integration

The active create-event flow now supports adding dates, weekly and monthly repeats, grouped date lists, and inline date/repeat editors. It follows the supplied `rush-hour-recurring-weekly-monthly (2).html` interaction reference using the app's existing design tokens and custom calendar/time controls.

Laravel now validates and persists explicit schedule drafts in the existing `events.recurrence_data` JSON column. **Explicit recurring publication remains blocked until public occurrences, inventory and admission are implemented.** Legacy rule-based schedules retain their existing editor and API behavior. No migrations were added.

## Editor behavior

- Choose **Recurring** to see the inline **Add event date** form immediately. Choose a date and times, optionally customize the name or cover, and select **Add date**. Saved rows appear above the form; **Add another date** reopens it below the list.
- The **Repeat** dropdown offers weekly/monthly choices. Its settings expand immediately beneath the selected row. Choose an inclusive **Repeat until** date, optionally set different times inline, and add the batch. Monthly repeats skip months without the source day number.
- Every repeated date remains visible beneath its source, with edit and remove actions on each row. There is no separate **View dates** step or truncated list. Removing the source reanchors the group and preserves its remaining dates and shared cover.
- Dates are bounded to a calendar year, with at most 24 sessions per date. New or edited sessions must end later on the same day. Additional sessions start at or after the previous session ends; equal start/end values, duplicate starts, overlaps and out-of-order additions are rejected. Existing saved overnight sessions remain readable and can be preserved unchanged when editing other details.
- Existing date-only days and unfinished drafts remain editable. Publication validation requires completed times; publication itself remains unavailable. Past dates are read-only in the editor.
- Both existing weekly/monthly configurations are retained. A saved-schedule selector appears when another configuration contains dates or drafts. New date groups can independently repeat weekly or monthly inside the active configuration.
- Inline changes are temporary until **Add date**, **Save changes** or **Add dates** is selected; **Cancel** discards the open editor. Only the parent event save confirms database persistence. Next/step navigation and event save are guarded while the mounted inline editor has a pending date or repeat range. Failed API saves retain the form. No separate browser schedule database is used.
- The calendar and time selectors are anchored dropdowns using the existing design tokens. Only one control opens at a time; outside clicks, focus changes, Escape and route changes close it. Existing custom time controls offer quarter-hour and every-minute choices with keyboard navigation. There are no schedule modal dialogs, nested modals or mobile full-screen schedule pages.

## API contract

Existing routes are reused:

- `POST /api/create-event` creates a draft.
- `GET /api/create-event/{id}` returns the draft for its owner.
- `PATCH /api/create-event/{id}` replaces a supplied recurrence object under the existing integer `version` check and transaction.
- `POST /api/create-event/{id}/publish` returns 422 for explicit recurring schedules. Completing occurrence-specific publication is a separate phase.

`recurrence` accepts unchanged legacy rules or the existing versioned shape:

```json
{
  "schemaVersion": 2,
  "activeMode": "weekly",
  "configurations": {
    "weekly": {
      "startDate": "2027-01-01",
      "endDateExclusive": "2027-01-09",
      "days": {
        "2027-01-01": {
          "inheritance": "independent",
          "sessions": [{ "startTime": "22:00", "endTime": "02:00" }],
          "name": "Friday music",
          "coverImage": "https://example.com/friday.png",
          "repeat": { "anchor": "2027-01-01", "frequency": "weekly" }
        },
        "2027-01-08": {
          "inheritance": "independent",
          "sessions": [{ "startTime": "19:00", "endTime": "21:00" }],
          "coverSource": "2027-01-01",
          "repeat": { "anchor": "2027-01-01", "frequency": "weekly" }
        }
      },
      "drafts": {},
      "sharedTemplate": null
    },
    "monthly": {
      "startDate": null,
      "endDateExclusive": null,
      "days": {},
      "drafts": {},
      "sharedTemplate": null
    }
  }
}
```

The stored range is start-inclusive/end-exclusive. The UI extends it as dates are added. Each configuration is bounded to one calendar year and 366 day/draft entries. Laravel validates every stored key against its configuration range. Older out-of-range retained frontend drafts must be corrected before saving; they are not silently discarded.

Optional day fields are `name` (100 characters, plain text), `coverImage` (existing URL or supported image data upload), `coverSource` (another date with a cover in this configuration), and `repeat` (anchor date and frequency). Shared cover references are one hop and cannot cross events. Repeats send one uploaded cover rather than a base64 copy per date. Existing `EventMediaService` handles format, size, pixel bounds, storage and ownership checks, and cleanup recognizes occurrence covers.

Laravel derives root timestamps from actual sessions in the active configuration using the event's IANA timezone. Previously saved overnight ends retain the following local date; new or changed sessions cannot use overnight times. Nonexistent daylight-saving times and overlaps are rejected. Root timestamps supplied by the caller cannot override the explicit schedule. The schedule remains a draft representation; day/session IDs do not establish public occurrences or admission rights.

Empty range dates and unfinished slot values use `null` on the wire. The client restores empty strings and normalizes PHP's empty `[]` maps to `{}`. The server returns the existing `{ data: { id, version, status, form } }` envelope. The adapter confirms the complete returned schedule, including uploaded-cover storage hashes; dropped or altered schedule content cannot produce a success toast.

## Integration and verification

The inline revision changes `src/components/recurring/RecurringEventSection.vue`, `ScheduleDatePicker.vue`, `ScheduleTimeDropdown.vue`, adds `ScheduleRepeatEditor.vue` in that directory, updates `src/styles/recurring-schedule.css`, and adds a pending-editor guard to `src/pages/CreateEvent.vue`. The existing utilities, save service, recurrence schema and receiving handlers are reused. The two schedule scripts were updated to verify the inline behavior and unchanged persistence contract.

Backend changes are already applied in `C:/Users/HP/kakabackend`: `ExplicitEventSchedule.php`, `EventEditorValidation.php`, `CreateEventService.php`, `EventMediaService.php`, and `tests/Feature/ExplicitEventScheduleTest.php`. Deploy those changes before the frontend. No endpoint registration, migration, data reset or backfill is required. Use the existing backend on port 8000 and frontend on port 5174.

Executed checks:

- `node scripts/check-repeat-event-dates.mjs`: weekly/monthly previews, skipped months, leap years, custom times, grouping/removal, shared covers, overnight collisions, duplicate/atomic validation and Vue integration.
- `node scripts/check-explicit-schedule.mjs`: schedule state, drafts, mode isolation, service failures, returned-schedule verification and correct/incorrect uploaded-cover confirmation. HTTP responses in this frontend suite are mocked.
- `node scripts/check-recurrence-ui.mjs`: legacy rule-based controls and unchanged payloads.
- Targeted ESLint, Prettier and `npm.cmd run build`.
- Laravel Pint on the five changed PHP files, and isolated in-memory SQLite suites: `ExplicitEventScheduleTest`, `CreateEventTest`, `EventTimingContractTest`. These exercise real database save/read-back, malformed input, unauthorized access, stale versions/retries, failure rollback, covers, overnight times, DST and the publication gate.
- The existing simultaneous-editor test was attempted and skipped because real row-lock tests require an isolated MySQL/MariaDB database. SQLite stale-version rejection was verified; simultaneous row locking was not.

The inline revision also ran `node scripts/check-workspace-editor.mjs` to verify existing event-section saves, validation, denied access, conflicts, retries and duplicate-submit handling. `check-repeat-event-dates.mjs` now asserts that the first date form is inline, repeat settings appear immediately after the source row, all repeated dates remain visible, the calendar is a dropdown, and its value stays a canonical `YYYY-MM-DD` string. `check-explicit-schedule.mjs` verifies that pending inline edits block event saves without making an API request. All four frontend suites, targeted ESLint and the production build passed.

General create-event security was reviewed across the authenticated routes, Sanctum/CSRF middleware, owner policy, whitelisted persistence service, input/media validation, existing transaction/version handling and public serializers. No production backend change was needed for this UI revision. A new `tests/Feature/CreateEventSecurityTest.php` tests forged ownership/status/price/capacity fields, actual CSRF middleware for create/edit/publish, create-attempt throttling, foreign-owned image rejection, disguised uploads and failed-write rollback.

The security verification command was `php artisan test --compact --filter="CreateEventSecurityTest|ApiSecurityTest|EventLifecycleIntegrityTest|ExplicitEventScheduleTest|CreateEventTest"`: **39 tests passed, 513 assertions**, on isolated SQLite. Pint passed for the new security test. This verifies those controls; it is not a deployed-environment penetration test.

The inline revision added only the backend security test. The following time-order refinement updates the existing receiving validation without changing the JSON shape or endpoints. Keep the backend foundation deployed. The draft flow is ready for manual end-to-end testing. Browser access was unavailable, so desktop/mobile appearance, dropdown positioning, keyboard focus and actual browser save/reload remain unverified. Test **Create event → Recurring → enter date/times → Add date → Repeat → choose frequency/range → Add dates → Save draft**, then reload and edit it.

## Same-day session and spacing refinement

The occurrence form places **Customize this occurrence** on the left and **Add another time for the same day** on the right in one grid row. The redundant original-details explanation is removed. The action row and Done footer use smaller existing spacing tokens. The date, times, optional details and Add date action remain in the same card.

The end dropdown disables choices at or before the selected start. Later session starts disable choices before the previous end. Earlier session ends also respect the next selected start. Add another time is available only after the current sessions are complete and another same-day range can fit. Changing a start clears an end that has become invalid. Quarter-hour/every-minute modes, keyboard navigation and repeat-date custom times use the same bounds. Different dates remain independently editable.

Frontend files changed in this refinement: `src/components/recurring/RecurringEventSection.vue`, `ScheduleTimeDropdown.vue`, `ScheduleRepeatEditor.vue`, `src/utils/explicitSchedule.js`, `src/utils/repeatEventDates.js`, `src/styles/recurring-schedule.css`, `scripts/check-repeat-event-dates.mjs`, and this note.

Backend files changed: `app/Services/ExplicitEventSchedule.php`, `EventEditorValidation.php`, `CreateEventService.php`, and `tests/Feature/ExplicitEventScheduleTest.php`. New/changed session arrays are validated in submitted order before any sorting; callers cannot bypass the rule by posting directly. The locked event's existing sessions and timezone are passed internally to preserve unchanged older records. No client-supplied exemption is accepted. Switching timezone or changing an older overnight session requires valid same-day times.

Deploy the receiving-validator changes with the frontend update; no migration, endpoint, field rename or data rewrite is needed. Existing ownership, CSRF, transaction/version, media and publication checks remain in place. The same five isolated backend suites passed again: **40 tests, 541 assertions**. Added cases verify equal/earlier ends, new overnight rejection, duplicate starts, reversed order, adjacent sessions, failed-write recovery, stale-version rejection and unchanged-record preservation. Frontend checks cover disabled choices, keyboard skipping, dependent-time clearing, same-day additions and the unchanged save contract. Manual browser verification remains outstanding.

Recurring publication, occurrence-specific public pages, ticket stock and admission remain release blockers for a complete recurring-event product. Draft-create requests still use the existing non-idempotent create endpoint; a request whose response is lost must not be represented as a confirmed failure or blindly retried as a new event. Do not infer per-occurrence inventory or rewrite historical purchases from this JSON.
