import { formatMoneyMinor } from '@/utils/dashboardFormat'

export function saleArrival(arrived, total) {
  if (arrived == null || total == null || arrived < 0 || total < 0 || arrived > total)
    return 'Not available'
  if (total === 1) return arrived === 1 ? 'Arrived' : 'Yet to arrive'
  if (total > 0 && arrived === total) return `All ${total} arrived`
  return `${arrived} of ${total} arrived`
}

export function saleProducts(order, free = false) {
  if (!order.products?.length)
    return [{ quantity: 'Not available', description: order.ticketNames || '' }]
  return order.products.map((product) => {
    const quantity = Number(product.quantity)
    const places = Number(product.people_per_unit)
    const table = product.unit_type === 'table'
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      !Number.isSafeInteger(places) ||
      places < 1
    )
      return { quantity: 'Not available', description: product.ticket_name }
    return {
      quantity: table
        ? `${quantity} ${quantity === 1 ? 'table' : 'tables'} of ${places}`
        : `${quantity} ${free ? (quantity === 1 ? 'place' : 'places') : quantity === 1 ? 'ticket' : 'tickets'}`,
      description:
        table || places > 1
          ? `${product.ticket_name} · ${quantity * places} ${quantity * places === 1 ? 'guest' : 'guests'}`
          : product.ticket_name,
    }
  })
}

export function saleAmount(order) {
  if (order.amountPaidMinor == null || !order.currency) return 'Not available'
  return formatMoneyMinor(order.amountPaidMinor, order.currency, {
    fractionDigits: order.amountPaidMinor % 100 === 0 ? 0 : 2,
  })
}

export const channelNames = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  x: 'X',
}
export function arrivalWords(tickets, everArrived) {
  const count = tickets.filter((t) => everArrived(t.id)).length
  if (tickets.length === 1) return count ? 'Arrived' : 'Not arrived yet'
  if (count === tickets.length) return `All ${tickets.length} guests arrived`
  return count ? `${count} of ${tickets.length} guests arrived` : 'No guests have arrived yet'
}
export function visitSessions(rows) {
  const sessions = []
  for (const visit of rows) {
    if (visit.kind === 'in') sessions.push({ entry: visit, exit: null })
    else if (visit.kind === 'out') {
      const open = [...sessions].reverse().find((s) => !s.exit)
      if (open) open.exit = visit
    }
  }
  return sessions
}
export function visitDate(value, timezone = 'Africa/Lagos', timeOnly = false) {
  if (!value || !Number.isFinite(new Date(value).getTime())) return 'Time not recorded'
  try {
    return new Intl.DateTimeFormat(timeOnly ? 'en-US' : 'en-GB', {
      timeZone: timezone,
      ...(timeOnly
        ? { hour: 'numeric', minute: '2-digit', hour12: true }
        : { day: 'numeric', month: 'short', year: 'numeric' }),
    }).format(new Date(value))
  } catch {
    return 'Time not recorded'
  }
}
