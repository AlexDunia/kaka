from pathlib import Path
p = Path('C:/Users/HP/kakabackend/tests/Feature/RegistrationAdmissionTest.php')
s = p.read_text()
anchor = '    public function test_table_partial_entry_exit_and_explicit_reentry_are_persistent_and_idempotent(): void'
tests = '''    public function test_context_summary_tracks_confirmed_entries_independently_of_history_pages(): void
    {
        [$owner, $event, $ticket, $entrance] = $this->ticket();
        $this->actingAs($owner);
        $url = '/api/event-operations/'.$event->id.'/admission';
        $this->getJson($url)->assertOk()->assertJsonPath('data.summary.has_entries', false)
            ->assertJsonPath('data.summary.latest_entry', null)->assertJsonPath('data.summary.totals.checked_in', 0)
            ->assertJsonPath('data.entrances.0.can_check_in', true);
        $seat = Attendee::where('ticket_id', $ticket->id)->orderBy('seat_index')->firstOrFail();
        $seat->update(['name' => 'Adebayo']);
        $key = (string) Str::uuid();
        $this->scan($event, $ticket, $entrance, key: $key)->assertOk();
        $this->scan($event, $ticket, $entrance, key: $key)->assertOk();
        $this->getJson($url.'?page=99')->assertOk()->assertJsonPath('data.summary.has_entries', true)
            ->assertJsonPath('data.summary.latest_entry.attendee_name', 'Adebayo')
            ->assertJsonPath('data.summary.latest_entry.count', 1)
            ->assertJsonPath('data.summary.totals.checked_in', 1)->assertJsonPath('data.summary.totals.inside_now', 1);
        $this->scan($event, $ticket, $entrance, direction: 'out')->assertOk();
        $this->getJson($url)->assertOk()->assertJsonPath('data.summary.totals.checked_in', 1)
            ->assertJsonPath('data.summary.totals.inside_now', 0);
        $event->update(['lifecycle_state' => 'completed']);
        $this->getJson($url)->assertOk()->assertJsonPath('data.entrances.0.can_check_in', false);
        $this->actingAs(User::factory()->create())->getJson($url)->assertForbidden();
    }

    public function test_door_context_does_not_expose_guest_names_or_event_wide_counts(): void
    {
        [$owner, $event, $ticket, $entrance] = $this->ticket();
        $this->actingAs($owner);
        $this->scan($event, $ticket, $entrance)->assertOk();
        $staff = User::factory()->create();
        DB::table('event_staff')->insert(['event_id' => $event->id, 'user_id' => $staff->id, 'role' => 'door', 'active' => true, 'entrance_id' => $entrance, 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($staff)->getJson('/api/event-operations/'.$event->id.'/admission')
            ->assertOk()->assertJsonPath('data.summary.latest_entry.attendee_name', null)
            ->assertJsonPath('data.summary.totals', null)->assertJsonPath('data.summary.has_entries', true);
    }

'''
assert anchor in s
p.write_text(s.replace(anchor, tests + anchor, 1))
