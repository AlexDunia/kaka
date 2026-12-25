<?php

namespace App\Support;

use Carbon\CarbonImmutable;

final class EventTiming
{
    /** Presentation only: never changes publication, purchase or admission rules. */
    public static function describe(string $status, CarbonImmutable $now, ?CarbonImmutable $start, ?CarbonImmutable $end): array
    {
        $valid = $start !== null && ($end === null || $end >= $start);
        $today = $valid ? $start->startOfDay() : null;
        $tomorrow = $today?->subDay();
        // Without an explicit end, preserve the established event-local day policy.
        $effectiveEnd = $valid ? ($end ?? $today->addDay()) : null;
        $days = $start === null ? null : max(0, (int) $now->startOfDay()->diffInDays($start->startOfDay(), false));
        $phase = $status !== 'active' ? $status : match (true) {
            ! $valid, $now < $start => 'upcoming',
            $now < $effectiveEnd => 'live',
            default => 'ended',
        };
        $state = $status !== 'active' ? $status : match (true) {
            ! $valid => 'unknown',
            $phase !== 'upcoming' => $phase,
            $now >= $today => 'today',
            $now >= $tomorrow => 'tomorrow',
            default => 'upcoming',
        };
        $label = match ($state) {
            'today' => 'Today',
            'tomorrow' => 'Tomorrow',
            'live' => 'Happening now',
            'ended' => 'Ended',
            'draft' => 'Draft',
            'cancelled' => 'Cancelled',
            'postponed' => 'Postponed',
            'unknown' => 'Date to be confirmed',
            'upcoming' => $days.' days to go',
            default => 'Your event',
        };

        return [
            'phase' => $phase,
            'days_to_go' => $days,
            'timing' => [
                'state' => $state,
                'label' => $label,
                'as_of' => $now->toIso8601String(),
                'tomorrow_at' => $tomorrow?->toIso8601String(),
                'today_at' => $today?->toIso8601String(),
                'ends_at' => $effectiveEnd?->toIso8601String(),
            ],
        ];
    }
}
