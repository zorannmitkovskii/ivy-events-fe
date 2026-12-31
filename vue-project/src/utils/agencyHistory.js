/**
 * What changed, in words, for one row of the agency's history (AG-56).
 *
 * <p>The server sends codes and counts; a code without words yet is left out
 * rather than shown raw.
 */
export function describe(row, { t, te, number, day }) {
  const { action, values = {}, people = {}, client } = row
  const word = (key) => (te(key) || te(key, 'en') ? t(key) : null)
  const lines = []
  const say = (key, params) => lines.push(t(`agencyHistory.${key}`, params))
  const sayIf = (key, name) => name && say(key, { name })

  if (client) say('client', { name: client })
  sayIf('person', people.subject || people.member || people.userId || people.toUserId)
  sayIf('invitedBy', people.invitedBy)
  sayIf('task', values.task)

  if (action === 'EVENT_PRIMARY_ORGANIZER_ASSIGNED') handedOver(people.previousOrganizerId, people.organizerId)
  if (action === 'EVENT_TASKS_TRANSFERRED') handedOver(people.from, people.to)
  if (action === 'EVENT_STATUS_CHANGED') handedOver(word(`agencyWork.status.${values.from}`), word(`agencyWork.status.${values.to}`))
  if (action === 'EVENT_POSTPONED') handedOver(day(values.from), day(values.to))
  function handedOver(from, to) {
    if (from || to) say('change', { from: from || '—', to: to || '—' })
  }

  const preset = values.preset || values.work
  sayIf('work', preset && word(`agencyHistory.presets.${preset}`))
  if (action === 'event.access.changed') difference(values.before, values.after, (scope) => word(`agencyHistory.scopes.${scope.replace(':', '_')}`))
  if (action === 'WORKSPACE_PRIVILEGES_SET') difference(values.before, values.privileges, (name) => word(`privileges.names.${name}`))
  /** Rows from before the earlier set was recorded say only what the person holds since. */
  function difference(before, after = [], nameOf) {
    const said = (codes) => codes.map(nameOf).filter(Boolean).join(', ')
    const given = said(after.filter((code) => !(before ?? []).includes(code)))
    const taken = said((before ?? []).filter((code) => !after.includes(code)))
    if (given) say('given', { list: given })
    if (taken) say('taken', { list: taken })
  }

  if (action === 'event.guests.imported') {
    const count = (key) => values[key] ?? 0
    say('imported', { created: count('created'), filled: count('filled'), skipped: count('skipped'), rejected: count('rejected') })
  }
  sayIf('reason', values.reason && word(`crm.lost${values.reason}`))
  for (const key of ['tasks', 'callable', 'events', 'requests']) if (values[key] != null) say(key, { n: values[key] })
  const amount = values.amount ?? values.total ?? values.fee
  if (amount != null && amount !== 'null') say('amount', { n: number(amount) })
  if (values.outstanding != null) say('outstanding', { n: number(values.outstanding) })
  const instalments = values.instalments ?? values.installments
  if (instalments != null) say('instalments', { n: instalments })
  sayIf('format', values.format && String(values.format).toUpperCase())
  return lines
}
