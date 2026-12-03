from pathlib import Path
p = Path('C:/Users/HP/kakabackend/tests/Feature/DashboardAnalyticsTest.php')
s = p.read_text()
anchor = '    public function test_dashboard_only_lists_and_opens_owned_events(): void'
test = '''    public function test_promotion_summary_counts_only_completed_event_purchases(): void
    {
        $owner = User::factory()->create();
        [$event, $ticket] = $this->paidEvent($owner, 'Campus Talk');
        $discount = DB::table('event_discounts')->insertGetId(['event_id' => $event, 'code' => 'SYDNEY', 'name' => 'Sydney offer', 'partner' => 'Sydney', 'type' => 'percent', 'value' => 10, 'currency' => 'NGN', 'usage_limit' => 100, 'created_at' => now(), 'updated_at' => now()]);
        $paid = $this->insertPaidOrder($ticket, 1, 100000, now());
        $pending = $this->insertPaidOrder($ticket, 1, 200000, now());
        DB::table('orders')->where('id', $pending)->update(['status' => 'pending']);
        foreach ([$paid, $pending] as $order) {
            DB::table('discount_redemptions')->insert(['discount_id' => $discount, 'order_id' => $order, 'snapshot' => '{}', 'amount_minor' => 0, 'redeemed_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->actingAs($owner)->getJson('/api/dashboard/events/'.$event.'/overview')->assertOk()
            ->assertJsonCount(1, 'data.promotion_performance.discounts')
            ->assertJsonPath('data.promotion_performance.discounts.0.partner', 'Sydney')
            ->assertJsonPath('data.promotion_performance.discounts.0.purchases', 1)
            ->assertJsonPath('data.promotion_performance.discounts.0.revenue_minor', 100000);
        DB::table('orders')->where('id', $paid)->update(['status' => 'refunded']);
        $this->getJson('/api/dashboard/events/'.$event.'/overview')->assertOk()
            ->assertJsonCount(0, 'data.promotion_performance.discounts');
    }

'''
assert anchor in s
p.write_text(s.replace(anchor, test+anchor, 1))
