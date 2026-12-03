from pathlib import Path
p=Path('C:/Users/HP/kakabackend/app/Http/Controllers/Api/DashboardController.php');s=p.read_text();i=s.index('    public function shareLinks(');s=s[:i]+r"""    public function salesWeek(Request $request, Event $event, DashboardAnalyticsService $analytics): JsonResponse
    {
        Gate::authorize('update', $event);
        $validated = $request->validate(['week' => ['required', 'date_format:Y-m-d']]);
        $week = \Carbon\CarbonImmutable::createFromFormat('!Y-m-d', $validated['week'], $event->timezone ?: 'Africa/Lagos');
        abort_unless($week->isMonday(), 422, 'Choose a week starting on Monday.');

        return response()->json(['data' => $analytics->salesWeek($event, $validated['week'])]);
    }

"""+s[i:];p.write_text(s)
p=Path('C:/Users/HP/kakabackend/routes/api.php');s=p.read_text();needle="    Route::get(\n        '/events/{event}/share-links',";i=s.index(needle);s=s[:i]+"    Route::get('/events/{event}/sales-week', [DashboardController::class, 'salesWeek']);\n\n"+s[i:];p.write_text(s)
p=Path('C:/Users/HP/kakabackend/app/Services/Dashboard/DashboardAnalyticsService.php');s=p.read_text();i=s.index('    private function paidEventOrdersQuery');s=s[:i]+r"""    public function salesWeek(Event $event, string $week): array
    {
        $timezone = $event->timezone ?: 'Africa/Lagos';
        $start = CarbonImmutable::createFromFormat('!Y-m-d', $week, $timezone);
        $until = $start->addWeek();
        $instant = 'COALESCE(orders.paid_at, orders.created_at)';
        $query = $this->paidEventOrdersQuery($event)
            ->whereRaw("{$instant} >= ? AND {$instant} < ?", [$start->utc(), $until->utc()]);
        $local = $this->localTimeSql($instant, $timezone, $start->utc(), $until->utc());
        $daily = (clone $query)->selectRaw("DATE({$local}) AS day, SUM(order_items.quantity) AS units")
            ->groupBy('day')->pluck('units', 'day');
        $days = [];
        $today = CarbonImmutable::now($timezone)->startOfDay();
        for ($day = $start; $day < $until && $day <= $today; $day = $day->addDay()) {
            $days[] = ['date' => $day->toDateString(), 'units_sold' => (int) ($daily[$day->toDateString()] ?? 0)];
        }
        $sources = (clone $query)
            ->leftJoin('event_share_links as links', function ($join) use ($event) {
                $join->on('links.source_code', '=', 'order_items.source_code')->where('links.event_id', $event->id);
            })
            ->selectRaw("COALESCE(order_items.source_code, 'unattributed') AS source_code, MAX(links.label) AS label, SUM(order_items.quantity) AS units_sold")
            ->groupBy('order_items.source_code')->orderByDesc('units_sold')->orderBy('source_code')->limit(5)->get()
            ->map(fn ($row) => ['label' => $row->label ?: ($row->source_code === 'direct' ? 'Your event link' : 'Source not recorded'), 'units_sold' => (int) $row->units_sold])->all();
        $discounts = (clone $query)->join('discount_redemptions as redemptions', 'redemptions.order_id', '=', 'orders.id')
            ->join('event_discounts as discounts', 'discounts.id', '=', 'redemptions.discount_id')
            ->where('discounts.event_id', $event->id)->whereNotNull('redemptions.redeemed_at')
            ->selectRaw('discounts.id, discounts.code, MAX(discounts.partner) AS partner, COUNT(DISTINCT orders.id) AS orders')
            ->groupBy('discounts.id', 'discounts.code')->orderByDesc('orders')->orderBy('discounts.id')->limit(5)->get()
            ->map(fn ($row) => ['code' => $row->code, 'partner' => $row->partner, 'orders' => (int) $row->orders])->all();

        return ['week' => $week, 'timezone' => $timezone, 'days' => $days, 'sources' => $sources, 'discounts' => $discounts];
    }

"""+s[i:];p.write_text(s)
