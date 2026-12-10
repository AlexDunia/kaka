// This selects a local preview transport, never a server authentication bypass.
export const STATIC_MODE_KEY = 'rushhour:preview:v1:active'
const readMode = () => {
  try {
    return localStorage.getItem(STATIC_MODE_KEY) === 'true'
  } catch {
    return false
  }
}
const staticSession = readMode()
export const isStaticMode = () => staticSession
export const startStaticMode = () => {
  localStorage.setItem(STATIC_MODE_KEY, 'true')
  window.location.assign(`${import.meta.env?.BASE_URL || '/'}dashboard`)
}
export const exitStaticMode = () => {
  localStorage.removeItem(STATIC_MODE_KEY)
  window.location.assign(`${import.meta.env?.BASE_URL || '/'}login`)
}
export const previewStorageKey = (key) => (isStaticMode() ? `rushhour:preview:v1:${key}` : key)
