import { discountDestination } from './discountRoutes.js'

const labels = {
  attendees: 'Attendees',
  share: 'Promotions & discounts',
  email: 'Message attendees',
  checkin: 'Door check-in',
  payout: 'My earnings',
  settings: 'Settings',
  'event-page': 'Event preview',
}

export function overviewNavigationPlan(value) {
  const requested = typeof value === 'string' ? { view: value } : { ...value }
  if (requested.journey === 'discounts') {
    requested.view = 'share'
    requested.tab = 'discounts'
  }
  delete requested.journey
  const destination = discountDestination(requested)
  if (destination.view === 'share') {
    const steps = [{ cue: 'share', label: labels.share, destination: { view: 'share' } }]
    if (destination.tab === 'discounts') {
      steps.push({
        cue: 'discounts',
        label: 'Discounts',
        destination: { view: 'share', tab: 'discounts' },
      })
      if (destination.screen)
        steps.push({
          cue: destination.screen === 'create-discount' ? 'create-discount' : 'discounts',
          label:
            destination.screen === 'create-discount' ? 'Create discount code' : 'Discount code',
          destination,
        })
    } else {
      steps.push({ cue: 'promotion', label: 'Promotions', destination })
    }
    return { destination, steps }
  }
  if (destination.view === 'edit' || destination.view === 'settings') {
    return {
      destination,
      steps: [
        { cue: 'settings', label: labels.settings, destination: { view: 'settings' } },
        {
          cue: destination.tab || 'details',
          label: destination.tab === 'tickets' ? 'Ticket types' : 'Event details',
          destination,
        },
      ],
    }
  }
  return {
    destination,
    steps: [
      {
        cue: destination.view,
        label: labels[destination.view] || 'Event workspace',
        destination,
      },
    ],
  }
}

// One cancellable sequence for every overview route. Route changes remain authoritative.
export function createOverviewNavigator({ navigate, show, pause, ready, reducedMotion }) {
  let active
  function cancel() {
    active?.abort()
    active = null
    show(null)
  }
  async function go(value) {
    cancel()
    const plan = overviewNavigationPlan(value)
    if (reducedMotion()) {
      navigate(plan.destination)
      return
    }
    const request = new AbortController()
    active = request
    let previousRoute
    try {
      for (let index = 0; index < plan.steps.length; index++) {
        const step = plan.steps[index]
        show({ ...step, labels: plan.steps.map((item) => item.label), index })
        await pause(request.signal)
        if (request.signal.aborted) return
        const routeKey = JSON.stringify(step.destination)
        if (routeKey !== previousRoute) {
          navigate(step.destination, { replace: index > 0 })
          await ready(step.destination, request.signal)
          previousRoute = routeKey
        }
        if (request.signal.aborted) return
      }
      await pause(request.signal)
    } catch (error) {
      if (!request.signal.aborted) throw error
    } finally {
      if (active === request) cancel()
    }
  }
  return { go, cancel }
}
