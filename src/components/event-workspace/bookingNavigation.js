export function bookingHeader(view, query = {}, free = false) {
  const history = view === 'checkin' && Boolean(query.history)
  const booking = view === 'purchase' || (view === 'checkin' && Boolean(query.doorGuest))
  if (!history && !booking) return null
  const origin = query.returnDiscount ? { returnDiscount: query.returnDiscount } : {}
  const door = query.doorGuest || query.returnEntrance
  const entrance = query.returnEntrance ? { returnEntrance: query.returnEntrance } : {}
  if (history && query.order) {
    return {
      title: 'Guest visits',
      backLabel: door
        ? 'Back to guest details'
        : free
          ? 'Back to registration'
          : 'Back to purchase',
      destination: door
        ? {
            view: 'checkin',
            ...entrance,
            doorGuest: query.history,
            guest: query.history,
            order: query.order,
          }
        : { view: 'purchase', ...origin, order: query.order, guest: query.history },
    }
  }
  return {
    title: history
      ? 'Guest visits'
      : door
        ? 'Guest details'
        : free
          ? 'Registration details'
          : 'Purchase details',
    backLabel: door
      ? 'Back to door check-in'
      : query.returnDiscount
        ? 'Back to discounts'
        : free
          ? 'Back to registrations'
          : 'Back to purchases',
    destination: door
      ? { view: 'checkin', ...(query.returnEntrance ? { entrance: query.returnEntrance } : {}) }
      : query.returnDiscount
        ? { view: 'share', tab: 'discounts', screen: 'discount', code: query.returnDiscount }
        : { view: 'attendees' },
  }
}
