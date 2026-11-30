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
