/** What a client would like changed on a guest, line by line; only what differs (AG-79). */
export function guestDifferences({ before, after }, t) {
  const status = (value) => t(`clientGuests.status.${value ?? 'PENDING'}`)
  const table = (one) => one.table || t('clientGuests.noTable')
  return [
    before.name !== after.name && { what: t('clientGuests.name'), from: before.name, to: after.name },
    before.status !== after.status && { what: t('clientGuests.comes'), from: status(before.status), to: status(after.status) },
    before.tableId !== after.tableId && { what: t('clientGuests.table'), from: table(before), to: table(after) },
  ].filter(Boolean)
}
