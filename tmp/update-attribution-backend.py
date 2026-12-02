from pathlib import Path
root = Path('C:/Users/HP/kakabackend')
p = root / 'app/Http/Controllers/Api/EventOperationsController.php'
s = p.read_text()
needle = '    public function purchases(Request $request, Event $event, EventAccessService $access)'
method = '''    public function purchaseSources(Request $request, Event $event, EventAccessService $access)
    {
        $access->authorize($event, $request->user()->id, 'attendees');
        $input = $request->validate(['kind' => 'required|in:discount,social', 'page' => 'sometimes|integer|min:1']);
        if ($input['kind'] === 'social') {
            return response()->json(DB::table('event_share_links')->where('event_id', $event->id)
                ->orderBy('label')->orderBy('id')->paginate(50, ['id', 'label', 'source_code']));
        }
        $page = DB::table('event_discounts')->where('event_id', $event->id)->orderBy('code')->orderBy('id')
            ->paginate(50, ['id', 'code', 'name', 'partner', 'active', 'starts_at', 'ends_at', 'usage_limit']);
        $used = DB::table('discount_redemptions')->whereIn('discount_id', $page->getCollection()->pluck('id'))
            ->whereNotNull('redeemed_at')->selectRaw('discount_id, COUNT(*) AS total')->groupBy('discount_id')->pluck('total', 'discount_id');
        $page->through(function ($code) use ($used) {
            $code->status = ! $code->active ? 'paused'
                : ($code->starts_at && now()->lt($code->starts_at) ? 'scheduled'
                    : ($code->ends_at && now()->gte($code->ends_at) ? 'expired'
                        : (($used[$code->id] ?? 0) >= $code->usage_limit ? 'used-up' : 'available')));
            return $code;
        });
        return response()->json($page);
    }

'''
assert needle in s
s=s.replace(needle,method+needle)
needle="        return response()->json($query->orderByDesc('id')->paginate($input['per_page'] ?? 30));"
replacement='''        $page = $query->orderByDesc('id')->paginate($input['per_page'] ?? 30);
        // Two bounded lookups for this page; preserve the code and creator recorded at purchase.
        $redemptions = DB::table('discount_redemptions as r')->join('event_discounts as d', 'd.id', '=', 'r.discount_id')
            ->where('d.event_id', $event->id)->whereIn('r.order_id', $page->getCollection()->pluck('order_id'))
            ->whereNotNull('r.redeemed_at')->orderBy('r.id')->get(['r.order_id', 'r.snapshot'])->keyBy('order_id');
        $links = DB::table('event_share_links')->where('event_id', $event->id)
            ->whereIn('source_code', $page->getCollection()->pluck('source_code')->filter())->pluck('label', 'source_code');
        $page->through(function ($item) use ($redemptions, $links) {
            $redemption = $redemptions[$item->order_id] ?? null;
            $snapshot = $redemption ? json_decode($redemption->snapshot, true) : null;
            $completed = in_array($item->order->status, ['paid', 'registered', 'partially_refunded', 'refunded'], true);
            $item->setAttribute('attribution', [
                'discount' => $completed && $snapshot ? ['code' => $snapshot['code'] ?? null, 'partner' => $snapshot['partner'] ?? null] : null,
                'social' => $completed && $item->source_code ? ['code' => $item->source_code, 'label' => $links[$item->source_code] ?? $item->source_code] : null,
            ]);
            return $item;
        });
        return response()->json($page);'''
assert s.count(needle)==1
p.write_text(s.replace(needle,replacement))
p=root/'routes/api.php'
s=p.read_text(); needle="    Route::get('/attendees',"
assert needle in s
s=s.replace(needle,"    Route::get('/purchase-sources', [\\App\\Http\\Controllers\\Api\\EventOperationsController::class, 'purchaseSources']);\n"+needle)
p.write_text(s)
