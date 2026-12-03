<?php

namespace Tests\Feature;

use App\Models\EventDiscount;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\EventLifecycleFixtures;
use Tests\TestCase;

class DiscountCreationSecurityTest extends TestCase
{
    use EventLifecycleFixtures, RefreshDatabase;

    private function payload(array $changes = []): array
    {
        return [...['code' => 'SAVE15', 'name' => 'Friends', 'partner' => 'Sydney Talker', 'type' => 'percent', 'value' => 15, 'usage_limit' => 100, 'active' => true, 'ticket_type_ids' => null, 'starts_at' => null, 'ends_at' => null], ...$changes];
    }

    public function test_owner_can_create_same_day_and_optional_date_discounts(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 2)->startOfDay());
        $owner = User::factory()->create();
        $event = $this->lifecycleEvent($owner, true);
        $url = '/api/event-operations/'.$event->id.'/discounts';
        foreach ([[], ['starts_at' => '2026-12-02T00:00:00Z'], ['ends_at' => '2026-12-02T23:59:59Z'], ['starts_at' => '2026-12-02T00:00:00Z', 'ends_at' => '2026-12-02T23:59:59Z']] as $i => $dates) {
            $this->actingAs($owner)->postJson($url, $this->payload([...$dates, 'code' => 'SAVE'.$i]))->assertCreated();
        }
        $this->assertDatabaseCount('event_discounts', 4);
    }

    public function test_dates_and_malformed_fields_cannot_bypass_server_validation(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 2)->startOfDay());
        $owner = User::factory()->create();
        $event = $this->lifecycleEvent($owner, true);
        $url = '/api/event-operations/'.$event->id.'/discounts';
        $this->actingAs($owner);
        foreach ([
            ['starts_at' => '2026-12-02T00:00:00Z', 'ends_at' => '2026-12-01T23:59:59Z'],
            ['ends_at' => '2026-12-01T23:59:59Z'],
            ['starts_at' => '2026-02-30T00:00:00Z'],
            ['starts_at' => 'tomorrow'], ['ends_at' => '2026-12-10'],
            ['code' => ['SAVE15']], ['code' => '<script>alert(1)</script>'],
            ['name' => str_repeat('a', 101)], ['partner' => ['bad']],
            ['value' => 101], ['value' => 1.5], ['usage_limit' => 0], ['usage_limit' => 1.5],
            ['ticket_type_ids' => [999999]], ['active' => 'yes'],
        ] as $changes) {
            $this->postJson($url, $this->payload($changes))->assertUnprocessable();
        }
        $this->assertDatabaseCount('event_discounts', 0);
        $this->postJson($url, $this->payload())->assertCreated();
    }

    public function test_guests_other_owners_and_cross_event_resources_are_denied(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $event = $this->lifecycleEvent($owner, true);
        $foreign = $this->lifecycleEvent($other, true);
        $url = '/api/event-operations/'.$event->id.'/discounts';
        $this->postJson($url, $this->payload())->assertUnauthorized();
        $this->actingAs($other)->postJson($url, $this->payload())->assertForbidden();
        $this->actingAs($owner)->postJson($url, $this->payload(['ticket_type_ids' => [$foreign->ticketTypes->first()->id]]))->assertUnprocessable();
        $record = EventDiscount::create(['event_id' => $foreign->id, 'code' => 'OTHER', 'name' => 'Other offer', 'type' => 'percent', 'value' => 15, 'currency' => 'NGN', 'usage_limit' => 100, 'active' => true]);
        $this->putJson($url.'/'.$record->id, $this->payload(['version' => 1]))->assertNotFound();
        $this->assertDatabaseCount('event_discounts', 1);
    }

    public function test_duplicate_retry_and_stale_update_do_not_create_or_overwrite_records(): void
    {
        $owner = User::factory()->create();
        $event = $this->lifecycleEvent($owner, true);
        $url = '/api/event-operations/'.$event->id.'/discounts';
        $id = $this->actingAs($owner)->postJson($url, $this->payload())->assertCreated()->json('data.id');
        $this->postJson($url, $this->payload())->assertUnprocessable();
        $this->putJson($url.'/'.$id, $this->payload(['version' => 1, 'name' => 'Updated offer']))->assertOk();
        $this->putJson($url.'/'.$id, $this->payload(['version' => 1]))->assertConflict();
        $this->assertDatabaseCount('event_discounts', 1);
        $this->assertDatabaseHas('event_discounts', ['id' => $id, 'name' => 'Updated offer', 'version' => 2]);
    }
}
