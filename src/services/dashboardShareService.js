import api, { ensureCsrfCookie } from '@/api/axios'

export const getEventShareLinks = async (eventId, { signal } = {}) => {
  const response = await api.get(`/dashboard/events/${encodeURIComponent(eventId)}/share-links`, {
    signal,
  })

  return response.data.data
}

export const createEventShareLink = async (eventId, label, ownership = {}) => {
  await ensureCsrfCookie()

  const response = await api.post(`/dashboard/events/${encodeURIComponent(eventId)}/share-links`, {
    label,
    ...ownership,
  })

  return response.data.data
}

export const updateEventShareLink = async (eventId, linkId, payload) => {
  await ensureCsrfCookie()
  return (
    await api.put(
      `/dashboard/events/${encodeURIComponent(eventId)}/share-links/${encodeURIComponent(linkId)}`,
      payload,
    )
  ).data.data
}
