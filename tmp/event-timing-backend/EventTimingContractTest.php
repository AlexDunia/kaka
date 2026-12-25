<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class EventTimingContractTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_responses_share_the_timing_contract_and_deny_other_users(): void
    {
        $owner = User::factory()->create();
        $category = DB::table('categories')->insertGetId(['name' => 'Timing test']);
        $organizer = DB::table('organizers')->insertGetId(['name' => 'Timing organiser']);
        $address = DB::table('event_addresses')->insertGetId(['venue_name' => 'Lagos', 'address_line1' => '', 'city' => 'Lagos', 'state' => 'Lagos', 'postal_code' => '', 'country' => 'Nigeria']);
        $event = Event::create(['title' => 'Timing test', 'description' => '', 'category_id' => $category, 'organizer_id' => $organizer, 'address_id' => $address, 'date' => '2026-12-16 17:00:00', 'ends_at' => '2026-12-17 01:00:00', 'event_timezone' => 'Africa/Lagos', 'created_by' => $owner->id, 'status' => 'active', 'ticket_mode' => 'free', 'price' => 0, 'total_tickets' => 100, 'main_image' => '/test.jpg']);
        $url = '/api/dashboard/events/'.$event->id.'/overview';
        $this->getJson($url)->assertUnauthorized();
        try {
            foreach (['2026-12-15T12:00:00Z' => 'Tomorrow', '2026-12-16T12:00:00Z' => 'Today', '2026-12-16T17:00:00Z' => 'Happening now', '2026-12-17T01:00:00Z' => 'Ended'] as $instant => $label) {
                Carbon::setTestNow($instant);
                CarbonImmutable::setTestNow($instant);
                $this->actingAs($owner)->getJson($url)->assertOk()->assertJsonPath('data.event.timing.label', $label);
                $this->getJson('/api/dashboard/events')->assertOk()->assertJsonPath('data.0.timing.label', $label);
            }
            $this->actingAs(User::factory()->create())->getJson($url)->assertForbidden();
        } finally {
            Carbon::setTestNow();
            CarbonImmutable::setTestNow();
        }
    }
}
