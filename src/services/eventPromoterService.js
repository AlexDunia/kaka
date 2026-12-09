import api, { ensureCsrfCookie } from '@/api/axios'

const path = (eventId) => `/event-operations/${encodeURIComponent(eventId)}/promoters`
export const getEventPromoters = async (eventId, page = 1, signal) =>
  (await api.get(path(eventId), { params: { page }, signal })).data
export const getEventPromoterReport = async (eventId, promoterId, params = {}, signal) =>
  (await api.get(`${path(eventId)}/${encodeURIComponent(promoterId)}/report`, { params, signal }))
    .data.data
export const saveEventPromoter = async (eventId, name, id = null) => {
  await ensureCsrfCookie()
  return (await api[id ? 'put' : 'post'](`${path(eventId)}${id ? `/${id}` : ''}`, { name })).data
    .data
}
