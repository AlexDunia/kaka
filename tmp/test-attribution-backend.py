from pathlib import Path
p=Path('C:/Users/HP/kakabackend/tests/Feature/AttendeeSourcesTest.php')
s=p.read_text()
needle='    public function test_held_and_unpaid_redemptions_are_not_presented_as_discount_bookings(): void'
method='''    public function test_source_choices_and_row_attribution_are_scoped_and_preserve_history(): void
    {
        [$event, $other] = $this->sample();
        $root = '/api/event-operations/'.$event->id;
        $discount = DB::table('event_discounts')->where('event_id', $event->id)->first();
        DB::table('event_discounts')->where('id', $discount->id)->update(['active' => false, 'partner' => 'Current creator']);
        $this->getJson($root.'/purchase-sources?kind=discount')->assertOk()
            ->assertJsonPath('data.0.code', 'SAMPLE10')->assertJsonPath('data.0.status', 'paused');
        $this->getJson($root.'/purchase-sources?kind=social')->assertOk()->assertJsonFragment(['source_code' => 'wa']);
        $this->getJson($root.'/purchase-sources?kind=invalid')->assertUnprocessable();
        $this->getJson($root.'/purchase-sources?kind=discount&page=0')->assertUnprocessable();
        $this->getJson($root.'/purchases?source=discount')->assertOk()
            ->assertJsonPath('data.0.attribution.discount.code', 'SAMPLE10')
            ->assertJsonPath('data.0.attribution.discount.partner', 'Current creator')
            ->assertJsonPath('data.0.attribution.discount.partner_is_historical', false);
        $redemption = DB::table('discount_redemptions')->where('discount_id', $discount->id)->first();
        $snapshot = json_decode($redemption->snapshot, true);
        $snapshot['partner'] = 'Original creator';
        DB::table('discount_redemptions')->where('id', $redemption->id)->update(['snapshot' => json_encode($snapshot)]);
        DB::table('event_discounts')->where('id', $discount->id)->update(['code' => 'NEWCODE']);
        $rows = $this->getJson($root.'/purchases?source=discount&code=SAMPLE10')->assertOk()->json('data');
        $row = collect($rows)->firstWhere('order_id', $redemption->order_id);
        $this->assertSame('SAMPLE10', $row['attribution']['discount']['code']);
        $this->assertSame('Original creator', $row['attribution']['discount']['partner']);
        $this->assertTrue($row['attribution']['discount']['partner_is_historical']);
        $social = $this->getJson($root.'/purchases?source=social&channel=wa')->assertOk()->json('data');
        $this->assertTrue(collect($social)->contains(fn ($row) => ($row['attribution']['social']['code'] ?? null) === 'wa'));
        for ($index = 0; $index < 51; $index++) {
            DB::table('event_discounts')->insert(['event_id' => $event->id, 'code' => 'OPTION'.$index, 'name' => 'Offer', 'type' => 'percent', 'value' => 5, 'currency' => 'NGN', 'usage_limit' => 10]);
        }
        $this->getJson($root.'/purchase-sources?kind=discount')->assertOk()->assertJsonCount(50, 'data')->assertJsonPath('total', 52);
        $this->getJson($root.'/purchase-sources?kind=discount&page=2')->assertOk()->assertJsonCount(2, 'data');
        $this->actingAs(User::factory()->create());
        $this->getJson($root.'/purchase-sources?kind=discount')->assertForbidden();
        $this->getJson($root.'/purchase-sources?kind=social')->assertForbidden();
        $this->getJson($root.'/purchases')->assertForbidden();
    }

'''
assert needle in s
p.write_text(s.replace(needle,method+needle))
