from pathlib import Path
root = Path('C:/Users/HP/kakabackend')
p = root / 'app/Services/AdmissionService.php'
s = p.read_text()
anchor = '    private function credential('
method = '''    public function entryReason(Event $event, object $entrance): ?string
    {
        if (! $entrance->active) {
            return 'entrance_closed';
        }
        if ($event->status !== 'active' || in_array($event->lifecycle_state, ['cancelled', 'completed', 'archived'], true)) {
            return 'event_inactive';
        }
        if ($event->event_type === 'recurring') {
            return 'occurrence_unavailable';
        }
        $opens = $entrance->opens_at ? Carbon::parse($entrance->opens_at) : $event->date?->copy()->subHours(2);
        $closes = $entrance->closes_at ? Carbon::parse($entrance->closes_at) : $event->ends_at;

        return ! $opens || ! $closes || now()->lt($opens) || now()->gt($closes) ? 'entrance_closed' : null;
    }

'''
s = s.replace(anchor, method + anchor, 1)
start = s.index('            $reason = null;')
end = s.index('            $eligible = ', start)
s = s[:start] + "            $reason = $input['direction'] === 'in' ? $this->entryReason($event, $entrance) : null;\n" + s[end:]
p.write_text(s)
p = root / 'app/Http/Controllers/Api/AdmissionController.php'
s = p.read_text()
s = s.replace('EventAccessService $access)\n    {', 'EventAccessService $access, AdmissionService $admission)\n    {', 1)
start = s.index("        return response()->json(['data' => ['event'")
end = s.index('\n    }', start)
s = s[:start] + '''        $entrances = DB::table('event_entrances')->where('event_id', $event->id)
            ->when($scope, fn ($q) => $q->where('id', $scope))->orderBy('id')
            ->get(['id', 'name', 'active', 'opens_at', 'closes_at'])
            ->map(function ($row) use ($event, $admission) {
                $row->entry_reason = $admission->entryReason($event, $row);
                $row->can_check_in = $row->entry_reason === null;

                return \\App\\Support\\UtcDates::row($row);
            });
        $latest = DB::table('admission_movements')->where('event_id', $event->id)->where('direction', 'in')
            ->when($scope, fn ($q) => $q->where('entrance_id', $scope))->orderByDesc('id')->first();
        $latestEntry = null;
        if ($latest) {
            $ids = json_decode($latest->attendee_ids, true, flags: JSON_THROW_ON_ERROR);
            // Door staff see admission activity, never attendee or buyer identities.
            $name = $role !== 'door' && $ids
                ? DB::table('attendees')->where('event_id', $event->id)->where('id', $ids[0])->value('name') : null;
            $latestEntry = ['attendee_name' => $name, 'count' => (int) $latest->count,
                'occurred_at' => \\App\\Support\\UtcDates::row($latest)->occurred_at];
        }
        $totals = null;
        if ($role !== 'door') {
            $row = DB::table('attendees')->where('event_id', $event->id)->whereNotNull('ticket_id')
                ->selectRaw('COUNT(*) AS guests, SUM(CASE WHEN entries > 0 THEN 1 ELSE 0 END) AS checked_in, SUM(CASE WHEN inside = 1 THEN 1 ELSE 0 END) AS inside_now')->first();
            $totals = ['guests' => (int) $row->guests, 'checked_in' => (int) $row->checked_in,
                'inside_now' => (int) $row->inside_now, 'not_arrived' => (int) $row->guests - (int) $row->checked_in];
        }

        return response()->json(['data' => [
            'event' => $event->only(['id', 'title', 'date', 'ends_at', 'event_timezone', 'ticket_mode', 'allow_reentry', 'lifecycle_state']),
            'role' => $role, 'entrances' => $entrances,
            'summary' => ['has_entries' => $latest !== null, 'latest_entry' => $latestEntry, 'totals' => $totals],
        ]]);''' + s[end:]
p.write_text(s)
