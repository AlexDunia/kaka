// Remove only storage owned by the retired static application.
export function clearLegacyDemoData() {
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      const storage = window[name]
      const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
      for (const key of keys) {
        if (
          key?.startsWith('rushhour:static') ||
          key?.startsWith('rushhour:event-workspace:') ||
          key === 'rushhour-profile-follows'
        )
          storage.removeItem(key)
      }
      const user = JSON.parse(storage.getItem('user') || 'null')
      if (user?.id === 'static-organiser') {
        storage.removeItem('user')
        storage.removeItem('authProvider')
      }
      const cart = JSON.parse(storage.getItem('cartItems') || 'null')
      if (Array.isArray(cart)) {
        const liveItems = cart.filter(
          (item) =>
            item.demo !== true &&
            !(
              [900001, 900002, 900003].includes(Number(item.eventId)) &&
              Number(item.ticketId) >= 990001 &&
              Number(item.ticketId) <= 992999
            ),
        )
        if (liveItems.length !== cart.length) {
          storage.setItem('cartItems', JSON.stringify(liveItems))
          storage.removeItem('checkoutAttemptToken')
        }
      }
    } catch {
      // Storage can be disabled. It is never used to authenticate an account.
    }
  }
}

clearLegacyDemoData()
