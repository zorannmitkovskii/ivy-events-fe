import { api } from '@/services/api'
import { unwrap } from '@/services/vendorWorkspace.service'

const at = (id) => encodeURIComponent(id)
const job = (bookingId) => `/vendor-portal/jobs/${at(bookingId)}`
const one = async (answer) => unwrap(await answer)
const list = async (answer) => unwrap(await answer) ?? []
const withFile = (file, more = {}) => {
  const form = new FormData()
  if (file) form.append('file', file)
  Object.entries(more).forEach(([key, value]) => value && form.append(key, value))
  return form
}

/** One agreed job from the inside: what is to be done, by whom, and how it goes. Every change answers with the whole. */
export const vendorJobsService = {
  read: (bookingId) => one(api.get(job(bookingId))),
  write: (bookingId, card) => one(api.put(job(bookingId), card)),
  /** @param {string} stamp what was on the screen, so a newer order is never confirmed unseen */
  confirm: (bookingId, stamp) => one(api.post(`${job(bookingId)}/receipt`, { stamp })),
  attach: (bookingId, file) => one(api.post(`${job(bookingId)}/files`, withFile(file))),
  detach: (bookingId, id) => one(api.del(`${job(bookingId)}/files/${at(id)}`)),
  file: (bookingId, id) => api.get(`${job(bookingId)}/files/${at(id)}`, { responseType: 'blob' }),
  followTerm: (bookingId) => one(api.post(`${job(bookingId)}/term`)),

  tasks: (bookingId) => list(api.get(`${job(bookingId)}/tasks`)),
  addTask: (bookingId, task) => list(api.post(`${job(bookingId)}/tasks`, task)),
  changeTask: (bookingId, id, task) => list(api.put(`${job(bookingId)}/tasks/${at(id)}`, task)),
  removeTask: (bookingId, id) => list(api.del(`${job(bookingId)}/tasks/${at(id)}`)),
  applyTasks: (bookingId, source, lines) => list(api.post(`${job(bookingId)}/tasks/apply`, { source, lines })),
  finishTask: (bookingId, id, note, file) => list(api.post(`${job(bookingId)}/tasks/${at(id)}/done`, withFile(file, { note }))),
  reopenTask: (bookingId, id) => list(api.del(`${job(bookingId)}/tasks/${at(id)}/done`)),
  proof: (bookingId, id) => api.get(`${job(bookingId)}/tasks/${at(id)}/proof`, { responseType: 'blob' }),
  myTasks: () => list(api.get('/vendor-portal/my-tasks')),
  templates: () => list(api.get('/vendor-portal/job-templates')),
  saveTemplate: (name, lines) => list(api.post('/vendor-portal/job-templates', { name, lines })),
  removeTemplate: (id) => list(api.del(`/vendor-portal/job-templates/${at(id)}`)),

  marks: (bookingId) => list(api.get(`${job(bookingId)}/marks`)),
  /** `mark.id` comes from the phone, so the same press sent twice is written once. */
  mark: (bookingId, mark) => list(api.post(`${job(bookingId)}/marks`, mark)),
  changeMark: (bookingId, id, { shared, solved }) => list(api.put(`${job(bookingId)}/marks/${at(id)}`, { shared, solved })),
  removeMark: (bookingId, id) => list(api.del(`${job(bookingId)}/marks/${at(id)}`)),

  /** An agency's order: the agency answers what is asked, and hears of a job called off in the same moment (VD-55). */
  askChange: (bookingId, change) => one(api.post(`${job(bookingId)}/changes`, change)),
  withdrawChange: (bookingId) => one(api.del(`${job(bookingId)}/changes`)),
  callOff: (bookingId, reason) => one(api.post(`${job(bookingId)}/cancel`, { reason })),

  /** `{ deliverBy, closedAt, versions, clientAnswers, owed }` (VD-56) */
  delivery: (bookingId) => one(api.get(`${job(bookingId)}/delivery`)),
  promise: (bookingId, deliverBy) => one(api.put(`${job(bookingId)}/delivery`, { deliverBy })),
  deliver: (bookingId, what) => one(api.post(`${job(bookingId)}/delivery`, what)),
  answeredByHand: (bookingId, id, received, note) => one(api.post(`${job(bookingId)}/delivery/${at(id)}/answer`, { received, note })),
  close: (bookingId) => one(api.post(`${job(bookingId)}/closing`)),
  reopen: (bookingId) => one(api.del(`${job(bookingId)}/closing`)),

  /** Orders agencies sent, in the calendar or not yet. */
  agencyOrders: () => list(api.get('/vendor-portal/agency-orders')),
  receive: (serviceId, form) => one(api.post(`/vendor-portal/agency-orders/${at(serviceId)}`, form)),
}
