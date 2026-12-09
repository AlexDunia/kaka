import { platforms } from './promotionModel'

export const tierKey = (tier) =>
  ({ 'General admission': 'general', VIP: 'vip', 'Early bird': 'early' })[tier.type || tier.name] ||
  String(tier.id)
export const sourceName = (source) => platforms.find((p) => p.key === source)?.label || source

export const connectedReportFilters = (query) =>
  Object.fromEntries(
    ['promoter_id', 'attribution', 'currency', 'link_id', 'from_at', 'until_at']
      .filter((key) => query[key])
      .map((key) => [key, String(query[key])]),
  )

export function earningsFilters(query, overview) {
  const filters = {}
  if (query.tier) {
    const tier = (overview.ticket_types || []).find((item) =>
      [String(item.id), tierKey(item)].includes(String(query.tier)),
    )
    filters.ticket_type_id = tier?.id ?? -1
  }
  if (query.code) filters.code = String(query.code)
  if (query.source || query.channel) filters.channel = String(query.source || query.channel)
  if (query.person || query.buyer) filters.buyer = String(query.person || query.buyer)
  for (const key of ['week', 'month', 'from', 'until', 'period'])
    if (query[key]) filters[key] = String(query[key])
  return { ...filters, ...connectedReportFilters(query) }
}

// Calculations stay on Laravel. Missing evidence stays unknown at every level.
export function buildEarnings({ overview }) {
  const currency = overview.revenue?.currency
  const moneyGroup = (groups) => groups?.find((group) => group.currency === currency)
  const tiers = (overview.ticket_types || []).map((tier) => ({ ...tier, key: tierKey(tier) }))
  const present = (group) => ({
    count: group?.retained_product_units ?? null,
    paid: group?.seller_net_minor ?? null,
    saved: group?.discounts_minor ?? null,
    gross: group?.gross_minor ?? null,
  })
  const stats = (scope = {}) => {
    if (scope.code || (scope.tier && scope.channel)) return present(null)
    if (scope.tier) {
      const tier = tiers.find((item) => item.key === scope.tier)
      return { ...present(tier), count: tier?.sold_units ?? null }
    }
    if (scope.channel) {
      const source = overview.sources?.find((item) => item.source_code === scope.channel)
      return { ...present(source), count: source?.units_sold ?? null }
    }
    return present(moneyGroup(overview.metrics?.by_currency))
  }
  const summary = (key) => {
    const groups = overview.reporting?.[key]
    return groups?.length === 0
      ? { count: 0, paid: 0, saved: 0, gross: 0 }
      : present(moneyGroup(groups))
  }
  return { tiers, stats, discount: summary('discount_summary'), social: summary('social_summary') }
}
