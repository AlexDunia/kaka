from pathlib import Path
root = Path('C:/Users/HP/kakabackend')
p = root / 'app/Http/Controllers/Api/AdmissionController.php'
s = p.read_text().replace("\\App\\Support\\UtcDates::row($latest)->occurred_at", "\\App\\Support\\UtcDates::row($latest)['occurred_at']")
p.write_text(s)
p = root / 'app/Services/Dashboard/DashboardAnalyticsService.php'
s = p.read_text()
s = s.replace("            'sources' => $sources,", "            'sources' => $sources,\n            'promotion_performance' => ['discounts' => $this->discountPerformance($event)],", 1)
anchor = '    private function paidEventOrdersQuery('
method = '''    private function discountPerformance(Event $event): array
    {
        return DB::table('discount_redemptions as r')
            ->join('event_discounts as d', 'd.id', '=', 'r.discount_id')
            ->join('orders as o', 'o.id', '=', 'r.order_id')
            ->join('order_items as i', 'i.order_id', '=', 'o.id')
            ->where('d.event_id', $event->id)->where('i.event_id', $event->id)
            ->whereNotNull('r.redeemed_at')->whereIn('o.status', ['paid', 'partially_refunded'])
            ->groupBy('d.id', 'd.code', 'd.name', 'd.partner')
            ->selectRaw('d.id, d.code, d.name, d.partner, COUNT(DISTINCT o.id) AS purchases, SUM(i.line_total_minor - i.discount_minor - i.refunded_minor) AS revenue_minor')
            ->orderByDesc('purchases')->orderBy('d.id')->limit(5)->get()
            ->map(fn ($row) => ['id' => (int) $row->id, 'code' => $row->code, 'name' => $row->name,
                'partner' => $row->partner, 'purchases' => (int) $row->purchases, 'revenue_minor' => (int) $row->revenue_minor])->all();
    }

'''
assert anchor in s
s = s.replace(anchor, method+anchor, 1)
p.write_text(s)
