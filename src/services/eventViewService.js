import api from '@/api/axios'

const VISITOR_STORAGE_KEY = 'kakaVisitorId'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
let memoryVisitorId = null

const randomHex = (length) => {
  const bytes = new Uint8Array(Math.ceil(length / 2))

  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }

  return Array.from(bytes)
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, length)
}

const createVisitorId = () => {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID()
  }

  const variant = (8 + Math.floor(Math.random() * 4)).toString(16)

  return [
    randomHex(8),
    randomHex(4),
    `4${randomHex(3)}`,
    `${variant}${randomHex(3)}`,
    randomHex(12),
  ].join('-')
}

export const getVisitorId = () => {
  if (memoryVisitorId) return memoryVisitorId
  try {
    const existing = localStorage.getItem(VISITOR_STORAGE_KEY)

    if (typeof existing === 'string' && UUID.test(existing)) {
      memoryVisitorId = existing.toLowerCase()
      return memoryVisitorId
    }
  } catch {
    /* Tracking must still work within this page when storage is blocked. */
  }
  memoryVisitorId = createVisitorId()
  try {
    localStorage.setItem(VISITOR_STORAGE_KEY, memoryVisitorId)
  } catch {
    /* Keep the same in-memory identifier for the visit and checkout. */
  }
  return memoryVisitorId
}

export const trackEventView = async (eventId, { sourceCode = null } = {}) => {
  const payload = {
    visitor_id: getVisitorId(),
  }

  if (typeof sourceCode === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(sourceCode)) {
    payload.source_code = sourceCode.toLowerCase()
  }

  const post = () =>
    api.post(`/events/${encodeURIComponent(eventId)}/track-view`, payload, { timeout: 5000 })
  try {
    await post()
  } catch (error) {
    // One bounded retry is safe: Laravel deduplicates event + visitor + hour.
    const status = error.response?.status
    if (error.code === 'ERR_CANCELED' || (status && status < 500)) throw error
    await post()
  }
}
