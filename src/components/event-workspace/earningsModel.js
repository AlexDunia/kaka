import { platforms } from './promotionModel'
export const tierKey = (tier) =>
  ({ 'General admission': 'general', VIP: 'vip', 'Early bird': 'early' })[tier.type || tier.name] ||
  String(tier.id)
export const sourceName = (source) => platforms.find((p) => p.key === source)?.label || source
export function sumEarnings(rows) {
  return rows.reduce(
    (sum, row) => ({
      count: sum.count + row.count,
      paid: sum.paid + row.paid,
      saved: sum.saved + row.saved,
      gross: sum.gross + row.gross,
    }),
    { count: 0, paid: 0, saved: 0, gross: 0 },
  )
}
export function buildEarnings({ overview, codes = [], links = [] }) {
  const tiers = (overview.ticket_types || []).map((t) => ({
    ...t,
    key: tierKey(t),
    originalPrice: null,
  }))
  const rows = []
  const filter = (scope = {}) =>
    rows.filter(
      (row) =>
        (!scope.tier || row.tier === scope.tier) &&
        (!scope.code || row.code === scope.code) &&
        (!scope.channel || row.source === scope.channel),
    )
  const stats = (scope = {}) => ({
    count:
      scope.code || (scope.tier && scope.channel)
        ? null
        : scope.channel
          ? (overview.sources?.find((s) => s.source_code === scope.channel)?.units_sold ?? null)
          : scope.tier
            ? (tiers.find((t) => t.key === scope.tier)?.sold_units ?? null)
            : (overview.sales?.units_sold ?? null),
    paid:
      scope.code || (scope.tier && scope.channel)
        ? null
        : scope.channel
          ? (overview.sources?.find((s) => s.source_code === scope.channel)?.revenue_minor ?? null)
          : scope.tier
            ? (tiers.find((t) => t.key === scope.tier)?.revenue_minor ?? null)
            : (overview.revenue?.total_minor ?? null),
    saved: null,
    gross: null,
  })
  const codeRows = (tier) =>
    [
      ...new Set([
        ...filter({ tier })
          .map((r) => r.code)
          .filter(Boolean),
        ...codes
          .filter((c) => {
            const eligible =
              c.eligibleTypes || (Array.isArray(c.eligible) ? c.eligible : [c.eligible || 'all'])
            const t = tiers.find((t) => t.key === tier)
            return (
              !tier ||
              eligible.some((v) => ['all', tier, t?.name, String(t?.id)].includes(String(v)))
            )
          })
          .map((c) => c.code),
      ]),
    ]
      .map((code) => ({
        code,
        config: codes.find((c) => c.code === code),
        original: null,
        stats: stats({ tier, code }),
      }))
      .sort((a, b) => (b.stats.paid || 0) - (a.stats.paid || 0))
  const linked = links.map((link) => ({
    ...link,
    channel: link.source_code,
  }))
  const sourceRows = (tier) =>
    [
      ...new Set([
        ...filter({ tier })
          .map((r) => r.source)
          .filter(Boolean),
        ...(!tier ? (overview.sources || []).map((s) => s.source_code) : []),
        ...linked.map((l) => l.channel),
      ]),
    ]
      .map((source) => ({
        source,
        label: overview.sources?.find((s) => s.source_code === source)?.label || sourceName(source),
        stats: stats({ tier, channel: source }),
        links: linked.filter((l) => l.channel === source),
      }))
      .sort((a, b) => (b.stats.paid || 0) - (a.stats.paid || 0))
  const people = []
  const buyers = (scope = {}, search = '') =>
    people.filter(
      (p) =>
        (!scope.tier || p.tier === scope.tier) &&
        (!scope.code || p.tracking.code === scope.code) &&
        (!scope.channel || p.tracking.channel === scope.channel) &&
        [
          p.ticket.name,
          p.ticket.email,
          p.ticket.id,
          p.order.buyer,
          p.order.email,
          p.order.id,
          p.tracking.code,
        ]
          .join(' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
  return {
    tiers,
    stats,
    codeRows,
    sourceRows,
    buyers,
    rows,
    discount: { count: null, paid: null, saved: null },
    social: {
      count: (overview.sources || []).every((s) => s.units_sold != null)
        ? (overview.sources || []).reduce((n, s) => n + s.units_sold, 0)
        : null,
      paid: (overview.sources || []).reduce((n, s) => n + (s.revenue_minor || 0), 0),
    },
  }
}
