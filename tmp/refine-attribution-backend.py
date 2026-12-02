from pathlib import Path
root=Path('C:/Users/HP/kakabackend')
p=root/'app/Http/Controllers/Api/EventOperationsController.php'
s=p.read_text().replace("get(['r.order_id', 'r.snapshot'])->keyBy('order_id')", "get(['r.order_id', 'r.snapshot', 'd.partner'])->keyBy('order_id')")
s=s.replace("'partner' => $snapshot['partner'] ?? null", "'partner' => array_key_exists('partner', $snapshot) ? $snapshot['partner'] : $redemption->partner, 'partner_is_historical' => array_key_exists('partner', $snapshot)")
p.write_text(s)
p=root/'app/Services/Commerce/DiscountService.php'
s=p.read_text().replace("'code' => $offer->code, 'type'", "'code' => $offer->code, 'partner' => $offer->partner, 'type'")
p.write_text(s)
