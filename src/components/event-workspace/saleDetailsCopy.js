export const buyerName = (order) => order?.buyer?.trim() || 'Buyer name not provided'
export const buyerShortName = (order) => order?.buyerFirstName?.trim() || buyerName(order)
export const guestName = (guest) =>
  guest?.originalName?.trim() || `Guest ${guest?.guest_number ?? guest?.id ?? ''}`.trim()

export function saleDescription(order) {
  if (!order) return ''
  const buyer = buyerName(order)
  if (order.people == null || order.quantity == null) return 'Purchase details are not available.'
  const guests = `${order.people} ${order.people === 1 ? 'guest' : 'guests'}`
  const completed = ['paid', 'registered', 'partially_refunded', 'refunded'].includes(order.payment)
  const tablesOnly =
    order.products?.length && order.products.every((item) => item.unit_type === 'table')
  const action = !completed ? 'requested' : order.complimentary || tablesOnly ? 'booked' : 'bought'
  const units = tablesOnly
    ? `${order.quantity} ${order.quantity === 1 ? 'table' : 'tables'}`
    : order.products?.some((item) => item.unit_type === 'table')
      ? 'tickets and tables'
      : order.quantity === 1
        ? 'a ticket'
        : 'tickets'
  return `${buyer} ${action} ${units} for ${guests}.`
}

export function guestArrival(guest) {
  if (guest?.entries == null || guest?.inside == null) return 'Not available'
  if (!guest.entries) return 'Not yet'
  if (!guest.inside) return 'Checked out'
  return guest.entries > 1 && guest.last_check_out_at ? 'Back at your event' : 'Arrived'
}
