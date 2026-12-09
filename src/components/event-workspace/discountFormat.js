// Fixed discounts use minor currency units on the API and major units in the form.
export function discountFromApi(record) {
  return {
    ...record,
    value: record.type === 'fixed' ? record.value / 100 : record.value,
    limit: record.usage_limit,
    start: record.starts_at?.slice(0, 10) || '',
    end: record.ends_at?.slice(0, 10) || '',
    eligible: record.ticket_type_ids?.map(String) || ['all'],
    used: Number(record.used || 0),
  }
}

export function discountToApi(offer) {
  return {
    code: offer.code.trim().toUpperCase(),
    name: offer.name.trim(),
    partner: offer.partner.trim() || null,
    promoter_id: offer.promoter_id || null,
    type: offer.type,
    value: offer.type === 'fixed' ? Math.round(Number(offer.value) * 100) : Number(offer.value),
    usage_limit: Number(offer.limit),
    active: Boolean(offer.active),
    starts_at: offer.start ? `${offer.start}T00:00:00Z` : null,
    ends_at: offer.end ? `${offer.end}T23:59:59Z` : null,
    ticket_type_ids: offer.eligible.includes('all') ? null : offer.eligible.map(Number),
    ...(offer.version ? { version: offer.version } : {}),
  }
}
