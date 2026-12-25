<?php

namespace Tests\Unit;

use App\Support\EventTiming;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\TestCase;

class EventTimingTest extends TestCase
{
    public function test_event_local_boundaries_and_exact_start_and_end(): void
    {
        $start = CarbonImmutable::parse('2026-12-16T18:00:00+01:00');
        $end = CarbonImmutable::parse('2026-12-17T02:00:00+01:00');
        foreach ([
            ['2026-12-14T23:59:59+01:00', 'upcoming', '2 days to go'],
            ['2026-12-15T00:00:00+01:00', 'tomorrow', 'Tomorrow'],
            ['2026-12-16T00:00:00+01:00', 'today', 'Today'],
            ['2026-12-16T17:59:59+01:00', 'today', 'Today'],
            ['2026-12-16T18:00:00+01:00', 'live', 'Happening now'],
            ['2026-12-17T01:59:59+01:00', 'live', 'Happening now'],
            ['2026-12-17T02:00:00+01:00', 'ended', 'Ended'],
        ] as [$instant, $state, $label]) {
            $result = EventTiming::describe('active', CarbonImmutable::parse($instant), $start, $end);
            $this->assertSame($state, $result['timing']['state'], $instant);
            $this->assertSame($label, $result['timing']['label'], $instant);
            $this->assertSame(in_array($state, ['tomorrow', 'today']) ? 'upcoming' : $state, $result['phase']);
        }
    }

    public function test_timezone_midnight_and_daylight_saving_use_calendar_days(): void
    {
        $zone = 'America/New_York';
        $start = CarbonImmutable::parse('2026-03-08 18:00:00', $zone);
        $result = EventTiming::describe('active', CarbonImmutable::parse('2026-03-07 23:30:00', $zone), $start, null);
        $this->assertSame('Tomorrow', $result['timing']['label']);
        $this->assertSame('2026-03-08T00:00:00-05:00', $result['timing']['today_at']);
        $this->assertSame('2026-03-09T00:00:00-04:00', $result['timing']['ends_at']);
        $this->assertSame('Ended', EventTiming::describe('active', CarbonImmutable::parse('2026-03-09 00:00:00', $zone), $start, null)['timing']['label']);
    }

    public function test_invalid_dates_and_publication_overrides_do_not_claim_a_live_event(): void
    {
        $now = CarbonImmutable::parse('2026-12-15T12:00:00Z');
        foreach (['draft' => 'Draft', 'cancelled' => 'Cancelled', 'postponed' => 'Postponed'] as $status => $label) {
            $this->assertSame($label, EventTiming::describe($status, $now, $now->subDay(), null)['timing']['label']);
        }
        $this->assertSame('unknown', EventTiming::describe('active', $now, null, null)['timing']['state']);
        $this->assertSame('unknown', EventTiming::describe('active', $now, $now->addDay(), $now)['timing']['state']);
    }
}
