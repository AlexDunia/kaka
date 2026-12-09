import api, { ensureCsrfCookie } from '@/api/axios'

export const getOrganizerNotifications = async (eventId, cursor, signal) =>
  (
    await api.get('/organizer/notifications', {
      params: { event_id: eventId, per_page: 20, cursor: cursor || undefined },
      signal,
    })
  ).data
export const getOrganizerUnreadCount = async (eventId, signal) =>
  (
    await api.get('/organizer/notifications/unread-count', {
      params: { event_id: eventId },
      signal,
    })
  ).data.data.unread_count
export const readOrganizerNotification = async (id) => {
  await ensureCsrfCookie()
  return (await api.patch(`/organizer/notifications/${encodeURIComponent(id)}/read`)).data.data
}
export const readAllOrganizerNotifications = async (eventId, throughId) => {
  await ensureCsrfCookie()
  return (
    await api.post('/organizer/notifications/read-all', {
      event_id: eventId,
      through_id: throughId,
    })
  ).data
}
