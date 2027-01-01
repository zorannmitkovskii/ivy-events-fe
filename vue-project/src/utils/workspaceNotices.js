/**
 * What a notice in the workspace bell is about and where it leads (AG-57).
 *
 * <p>A notice about an event names it in the address (`?eventId=`): the event
 * workspace selects it only when it is one of the person's own, so a link never
 * shows another event under this one's name.
 */
export const KINDS = ['ASSIGNMENT', 'SCHEDULE', 'DEADLINE', 'REQUEST', 'APPROVAL', 'OTHER']

const inEvent = (section) => (params) => (params.eventId ? { path: `dashboard/events/${section}`, query: { eventId: params.eventId } } : null)
const overview = inEvent('overview')
const task = (params) => (params.taskId ? { path: 'agency/tasks', query: { task: params.taskId } } : inEvent('tasks')(params))
/** A job opens itself; who got the news without one goes to the list. */
const vendorJob = (params) => (params.bookingId ? { path: `vendor/jobs/${encodeURIComponent(params.bookingId)}` } : vendorAgencies())
/** The vendor reads the answer on the job, whoever received it where the service is. */
const handedOver = (params) => (params.forVendor || (params.bookingId && !params.eventId) ? vendorJob(params) : inEvent('quotes')(params))
const vendorAgencies = () => ({ path: 'vendor/agencies' })
const vendorInbox = (params) => ({ path: 'vendor/inbox', ...(params?.inquiryId && { query: { inquiry: params.inquiryId } }) })
/** The same news goes to either side of a deal; each opens it on its own screen (VD-26). */
const deal = (params) => (params.forVendor ? vendorInbox(params) : inEvent('quotes')(params))

const NOTICES = {
  TASK_GIVEN: ['ASSIGNMENT', task],
  TASK_MENTION: ['ASSIGNMENT', task],
  EVENT_TASKS_GIVEN: ['ASSIGNMENT', inEvent('tasks')],
  EVENT_LEAD_GIVEN: ['ASSIGNMENT', overview],
  EVENT_WORK_GIVEN: ['ASSIGNMENT', overview],
  EVENT_TRANSFERRED_CLIENT: ['ASSIGNMENT', overview],
  EVENT_TRANSFERRED_AGENCY: ['ASSIGNMENT', overview],
  EVENT_DATE_CHANGED: ['SCHEDULE', overview],
  EVENT_CANCELLED_TEAM: ['SCHEDULE', overview],
  EVENT_REINSTATED_TEAM: ['SCHEDULE', overview],
  BOOKING_CANCELLED_CRITICAL_ADMIN: ['SCHEDULE'],
  BOOKING_CANCELLED_CRITICAL_COUPLE: ['SCHEDULE'],
  BOOKING_CANCELLED_CRITICAL_ORGANIZER: ['SCHEDULE', overview],
  BOOKING_CANCELLED_CRITICAL_AGENCY: ['SCHEDULE', overview],
  VENDOR_CANCELLED: ['SCHEDULE', inEvent('quotes')],
  TASK_BEFORE: ['DEADLINE', task],
  TASK_TODAY: ['DEADLINE', task],
  TASK_OVERDUE: ['DEADLINE', task],
  AGENCY_TASKS_OVERDUE: ['DEADLINE', () => ({ path: 'agency/tasks' })],
  CONTRACT_ENDING: ['DEADLINE', (params) => ({ path: 'agency/pipeline', query: { view: 'clients', client: params.clientId } })],
  INQUIRY_FOLLOW_UP: ['DEADLINE', vendorInbox],
  LEAD_FOLLOW_UP: ['DEADLINE', (params) => ({ path: 'agency/pipeline', query: { lead: params.leadId } })],
  AGENCY_EVENT_DEADLINE: ['DEADLINE', overview],
  AGENCY_SITE_INQUIRY: ['REQUEST', (params) => ({ path: 'agency/pipeline', query: { lead: params.leadId } })],
  CLIENT_MESSAGE: ['REQUEST', (params) => ({ path: 'agency/pipeline', query: { view: 'clients', client: params.clientId } })],
  CLIENT_GUEST_CHANGE: ['REQUEST', inEvent('guests')],
  EVENT_CONNECTED_AGENCY: ['REQUEST', overview],
  AGENCY_QUOTE_ASKED: ['REQUEST', vendorAgencies],
  AGENCY_WORK_CANCELLED: ['SCHEDULE', vendorJob],
  AGENCY_CHANGE_ACCEPTED: ['APPROVAL', vendorJob],
  AGENCY_CHANGE_DECLINED: ['APPROVAL', vendorJob],
  VENDOR_CHANGE_ASKED: ['REQUEST', inEvent('quotes')],
  JOB_DELIVERED: ['REQUEST', inEvent('quotes')],
  JOB_RECEIVED: ['APPROVAL', handedOver],
  JOB_CORRECTION: ['REQUEST', handedOver],
  AGENCY_WORK_ORDER: ['REQUEST', vendorJob],
  AGENCY_QUOTE_TAKEN: ['APPROVAL', vendorAgencies],
  AGENCY_QUOTE_REFUSED: ['APPROVAL', vendorAgencies],
  VENDOR_QUOTE_GIVEN: ['REQUEST', inEvent('quotes')],
  VENDOR_QUOTE_DECLINED: ['APPROVAL', inEvent('quotes')],
  AGENCY_PARTNER_INVITED: ['REQUEST', vendorAgencies],
  VENDOR_PARTNER_ACCEPTED: ['APPROVAL', () => ({ path: 'agency/vendors' })],
  VENDOR_PARTNER_DECLINED: ['APPROVAL', () => ({ path: 'agency/vendors' })],
  QUOTE_RECEIVED: ['REQUEST', inEvent('quotes')],
  VENDOR_INQUIRY_RECEIVED: ['REQUEST', vendorInbox],
  VENDOR_APPLICATION_SUBMITTED: ['REQUEST', () => ({ path: 'admin/vendor-queue' })],
  APPROVAL_GIVEN: ['APPROVAL', inEvent('approvals')],
  APPROVAL_REFUSED: ['APPROVAL', inEvent('approvals')],
  OFFER_ACCEPTED: ['APPROVAL', (params) => ({ path: 'agency/pipeline', query: { lead: params.leadId } })],
  OFFER_RETURNED: ['APPROVAL', (params) => ({ path: 'agency/pipeline', query: { lead: params.leadId } })],
  INQUIRY_MESSAGE: ['REQUEST', deal],
  BOOKING_DATE_ASKED: ['REQUEST', deal],
  BOOKING_HOLD_PLACED: ['REQUEST', deal],
  BOOKING_HOLD_ENDED: ['SCHEDULE', deal],
  BOOKING_CANCELLED: ['SCHEDULE', deal],
  QUOTE_RETURNED: ['APPROVAL', deal],
  BOOKING_DATE_ACCEPTED: ['APPROVAL', deal],
  BOOKING_DATE_DECLINED: ['APPROVAL', deal],
  BOOKING_AMOUNT_ASKED: ['REQUEST', deal],
  BOOKING_AMOUNT_ACCEPTED: ['APPROVAL', deal],
  BOOKING_AMOUNT_DECLINED: ['APPROVAL', deal],
  QUOTE_ACCEPTED: ['APPROVAL', vendorInbox],
  QUOTE_DECLINED: ['APPROVAL', vendorInbox],
  BOOKING_CONFIRMED_VENDOR: ['APPROVAL', vendorInbox],
  BOOKING_CONFIRMED_CLIENT: ['APPROVAL'],
  BOOKING_CONFIRMED_ORGANIZER: ['APPROVAL', overview],
}

export const kindOf = (item) => NOTICES[item?.template]?.[0] ?? 'OTHER'

/** `{ path, query }` without the language, or null when there is nothing to open. */
export function targetOf(item) {
  if (item?.open === false) return null
  return NOTICES[item?.template]?.[1]?.(item.params || {}) ?? null
}

/** The notices by kind; the kind with the newest one comes first, and inside it the order stays. */
export function grouped(items) {
  const groups = new Map()
  for (const item of items) {
    const kind = kindOf(item)
    if (!groups.has(kind)) groups.set(kind, [])
    groups.get(kind).push(item)
  }
  return [...groups].map(([kind, rows]) => ({ kind, rows, unread: rows.filter((row) => !row.read).length }))
}
