import { isStaticMode, previewStorageKey } from '@/demo/mode'
const storage = () => (isStaticMode() ? localStorage : sessionStorage)
import { v4 as uuidv4 } from 'uuid'
const ATTEMPT_KEY = previewStorageKey(`checkoutAttemptToken`),
  ORDER_TOKEN_PREFIX = previewStorageKey(`checkoutOrderToken:`)
export const getOrCreateCheckoutToken = () => {
  const existing = getActiveCheckout()?.checkoutToken || storage().getItem(ATTEMPT_KEY)
  if (existing) return existing
  const token = uuidv4()
  storage().setItem(ATTEMPT_KEY, token)
  return token
}
export const clearCheckoutAttempt = () => storage().removeItem(ATTEMPT_KEY)
export const rememberOrderToken = (orderId, token) => {
  if (orderId && token) storage().setItem(`${ORDER_TOKEN_PREFIX}${orderId}`, token)
}
export const getOrderToken = (orderId) =>
  orderId ? storage().getItem(`${ORDER_TOKEN_PREFIX}${orderId}`) : null

const RECOVERY_PREFIX = previewStorageKey(`checkoutOrderRecovery:`)
export const rememberOrderRecovery = ({ order_public_id, access_token, expires_at }) => {
  storage().setItem(
    `${RECOVERY_PREFIX}${order_public_id}`,
    JSON.stringify({ access_token, expires_at }),
  )
}
export const getOrderRecovery = (orderId) => {
  const key = `${RECOVERY_PREFIX}${orderId}`
  try {
    const record = JSON.parse(storage().getItem(key) || 'null')
    if (record?.access_token && Date.parse(record.expires_at) > Date.now())
      return record.access_token
  } catch {
    /* Discard invalid or expired capability storage. */
  }
  storage().removeItem(key)
  return null
}

// Keep unresolved orders separate from editable cart state. Never persist ticket credentials.
const ACTIVE_KEY = previewStorageKey(`checkoutActiveOrder`)
export const rememberActiveCheckout = ({ orderId, reference, checkoutToken }) => {
  if (checkoutToken)
    storage().setItem(ACTIVE_KEY, JSON.stringify({ orderId, reference, checkoutToken }))
}
export const getActiveCheckout = () => {
  try {
    const value = JSON.parse(storage().getItem(ACTIVE_KEY) || 'null')
    if (typeof value?.orderId === 'string' && typeof value?.checkoutToken === 'string') return value
  } catch {
    /* Discard invalid storage. */
  }
  return null
}
export const clearActiveCheckout = () => storage().removeItem(ACTIVE_KEY)
