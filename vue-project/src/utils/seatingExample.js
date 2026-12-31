/**
 * The six test guests of the seating guide, as data: the guide's table, the
 * demo on the home page and the file to download are the same rows (R30-05).
 */

/** `[name, table, household]` rows as guests; a guest without a table is unseated. */
export function exampleGuests(rows) {
  return (rows || []).map(([name, table]) => ({ name, table: table || '' }))
}

/** The tables in the order the guide names them. */
export function exampleTables(rows) {
  return [...new Set((rows || []).map(([, table]) => table).filter(Boolean))]
}

/** Guests in each place before and after the guide seats whoever the table left out, at the last table. */
export function exampleResult(rows, unseated) {
  const guests = exampleGuests(rows)
  const tables = exampleTables(rows)
  const at = (list, table) => list.filter((guest) => guest.table === table).length
  const seated = guests.map((guest) => (guest.table ? guest : { ...guest, table: tables.at(-1) }))
  return [...tables, ''].map((table) => ({ place: table || unseated, before: at(guests, table), after: at(seated, table) }))
}

const cell = (value) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

/** The headings are the import's own; the mark at the start keeps Cyrillic readable in Excel. */
export function exampleCsv(head, rows) {
  return `\uFEFF${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}
