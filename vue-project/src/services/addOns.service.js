import { api } from '@/services/api'

const ADMIN = '/admin/add-ons'

/** Extra services: what an event can buy on top of its package. */
export const addOnsService = {
  /** What is on sale, what the event has, and the packages that decide what it is offered. */
  forEvent(eventId) {
    return api.get(`/events/${encodeURIComponent(eventId)}/add-ons`)
  },

  list() {
    return api.get(ADMIN)
  },

  create(payload) {
    return api.post(ADMIN, payload)
  },

  update(id, payload) {
    return api.put(`${ADMIN}/${encodeURIComponent(id)}`, payload)
  },

  remove(id) {
    return api.del(`${ADMIN}/${encodeURIComponent(id)}`)
  },

  /** Paid manual services, waiting or finished. */
  orders({ done = false, page = 0, size = 25 } = {}) {
    return api.get(`${ADMIN}/orders`, { params: { done, page, size } })
  },

  markDone(orderId, { done, note }) {
    return api.post(`${ADMIN}/orders/${encodeURIComponent(orderId)}/done`, { done, note })
  },
}
