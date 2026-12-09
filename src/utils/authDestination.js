const key = 'rushhour-auth-destination'
let pendingDestination

export function safeAuthDestination(value) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\u0000-\u0020]/.test(value)
  )
    return null
  let decoded
  try {
    decoded = decodeURIComponent(value)
  } catch {
    return null
  }
  if (decoded.startsWith('//') || /[\\\u0000-\u0020]/.test(decoded)) return null
  if (/^\/(login|register|auth)(\/|\?|#|$)/i.test(decoded)) return null
  return value
}

export function rememberAuthDestination(value) {
  const destination = safeAuthDestination(value)
  pendingDestination = destination
  try {
    if (destination) sessionStorage.setItem(key, destination)
    else sessionStorage.removeItem(key)
  } catch {
    /* The OAuth session also retains the intended destination. */
  }
}

export function takeAuthDestination() {
  let destination = pendingDestination
  pendingDestination = undefined
  try {
    if (destination === undefined) destination = safeAuthDestination(sessionStorage.getItem(key))
    sessionStorage.removeItem(key)
  } catch {
    /* In-page navigation still works when storage is blocked. */
  }
  return destination ?? null
}
