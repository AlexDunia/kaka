import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { eventTiming } from '../src/components/event-workspace/overviewModel.js'

const scenarios = [
  [
    '2026-12-14T22:59:59Z',
    '2026-12-16T17:00:00Z',
    '2026-12-17T01:00:00Z',
    'Africa/Lagos',
    '2 days to go',
  ],
  [
    '2026-12-14T23:00:00Z',
    '2026-12-16T17:00:00Z',
    '2026-12-17T01:00:00Z',
    'Africa/Lagos',
    'Tomorrow',
  ],
  ['2026-12-15T23:00:00Z', '2026-12-16T17:00:00Z', '2026-12-17T01:00:00Z', 'Africa/Lagos', 'Today'],
  ['2026-12-16T16:59:59Z', '2026-12-16T17:00:00Z', '2026-12-17T01:00:00Z', 'Africa/Lagos', 'Today'],
  [
    '2026-12-16T17:00:00Z',
    '2026-12-16T17:00:00Z',
    '2026-12-17T01:00:00Z',
    'Africa/Lagos',
    'Happening now',
  ],
  [
    '2026-12-17T00:59:59Z',
    '2026-12-16T17:00:00Z',
    '2026-12-17T01:00:00Z',
    'Africa/Lagos',
    'Happening now',
  ],
  ['2026-12-17T01:00:00Z', '2026-12-16T17:00:00Z', '2026-12-17T01:00:00Z', 'Africa/Lagos', 'Ended'],
  ['2026-03-08T04:30:00Z', '2026-03-08T22:00:00Z', null, 'America/New_York', 'Tomorrow'],
  ['2026-03-09T04:00:00Z', '2026-03-08T22:00:00Z', null, 'America/New_York', 'Ended'],
  [
    '2026-11-01T05:30:00Z',
    '2026-11-01T06:30:00Z',
    '2026-11-01T08:30:00Z',
    'America/New_York',
    'Today',
  ],
  ['2026-12-15T15:00:00Z', '2026-12-16T03:00:00Z', null, 'Asia/Tokyo', 'Today'],
  ['2026-12-15T12:00:00Z', null, null, 'Africa/Lagos', 'Date to be confirmed'],
  [
    '2026-12-15T12:00:00Z',
    '2026-12-16T12:00:00Z',
    '2026-12-15T12:00:00Z',
    'Africa/Lagos',
    'Date to be confirmed',
  ],
].map(([now, starts_at, ends_at, timezone, label]) => ({
  now,
  starts_at,
  ends_at,
  timezone,
  label,
  status: 'active',
}))
for (const status of ['draft', 'cancelled', 'postponed'])
  scenarios.push({
    ...scenarios[4],
    status,
    label: { draft: 'Draft', cancelled: 'Cancelled', postponed: 'Postponed' }[status],
  })

const backend = fileURLToPath(new URL('../../kakabackend/', import.meta.url))
const php = String.raw`
require 'vendor/autoload.php';
$cases = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$results = [];
foreach ($cases as $case) {
  $date = fn ($value) => $value === null ? null : \Carbon\CarbonImmutable::parse($value)->setTimezone($case['timezone']);
  $results[] = \App\Support\EventTiming::describe($case['status'], $date($case['now']), $date($case['starts_at']), $date($case['ends_at']));
}
echo json_encode($results, JSON_THROW_ON_ERROR);
`
const responses = JSON.parse(
  execFileSync('php', ['-r', php], {
    cwd: backend,
    input: JSON.stringify(scenarios),
    encoding: 'utf8',
  }),
)
scenarios.forEach((scenario, index) => {
  const now = Date.parse(scenario.now)
  const fallback = eventTiming(scenario, now)
  const server = responses[index]
  assert.equal(server.timing.label, scenario.label)
  assert.equal(fallback.label, scenario.label)
  assert.equal(fallback.state, server.timing.state)
  const responseEvent = {
    ...scenario,
    phase: server.phase,
    days_to_go: server.days_to_go,
    timing: server.timing,
  }
  assert.equal(eventTiming(responseEvent, now).label, scenario.label)
})
// A cached response must keep progressing without another API request.
const cached = { ...scenarios[0], phase: responses[0].phase, timing: responses[0].timing }
for (const scenario of scenarios.slice(0, 7))
  assert.equal(eventTiming(cached, Date.parse(scenario.now)).label, scenario.label)
console.log(
  `PASS: ${scenarios.length} shared PHP/JavaScript timing cases, event-local midnight, exact start/end, overnight, DST, missing/invalid dates, publication overrides and cached transitions.`,
)
