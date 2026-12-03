import api from '@/api/axios'

export const getDashboardEventsPage = async ({ signal, page = 1 } = {}) => {
  return (await api.get('/dashboard/events', { signal, params: { page, per_page: 30 } })).data
}
export const getDashboardEvents = async (options) => (await getDashboardEventsPage(options)).data

export const getDashboardSalesWeek = async (eventId, week, { signal } = {}) =>
  (
    await api.get(`/dashboard/events/${encodeURIComponent(eventId)}/sales-week`, {
      params: { week },
      signal,
    })
  ).data.data

export const getDashboardOverview = async (eventId, { signal } = {}) => {
  const response = await api.get(`/dashboard/events/${encodeURIComponent(eventId)}/overview`, {
    signal,
  })
  return response.data.data
}
