export function workspaceSkeletonVariant(page, query = {}) {
  if (page === 'checkin') {
    if (query.history) return 'guest-history'
    if (query.doorGuest) return 'purchase'
    if (query.entrance) return 'entrance-form'
    return query.tab === 'entrances' ? 'entrances' : 'checkin'
  }
  if (page === 'earnings') {
    if (query.screen) return 'earnings-detail'
    if (query.tab === 'payouts') return 'payouts'
    return 'earnings'
  }
  if (page === 'settings' || page === 'edit') {
    return (
      {
        tickets: 'editor-tickets',
        checkout: 'editor-checkout',
        access: 'access',
        payments: 'payouts',
      }[query.tab] || 'editor-details'
    )
  }
  return { messages: 'message', purchase: 'purchase', 'event-page': 'event-preview' }[page] || page
}
