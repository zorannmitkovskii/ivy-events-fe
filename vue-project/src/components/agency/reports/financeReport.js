import { formatMoney } from '@/utils/agencyFormat.js'

/** What the agency's events bring and cost, currency by currency (AG-120). */
const asked = ({ dateFrom, dateTo, choice }) => ({ from: dateFrom, to: dateTo, currency: choice })
const COLUMNS = ['sold', 'calledOff', 'cost', 'margin', 'percent', 'received', 'returned', 'paidOut', 'cash', 'clientDue', 'clientLater', 'vendorsDue', 'vendorsLater']

export const financeReport = {
  key: 'finance',
  preset: 'year',
  read: (service, filters) => service.financeReport(asked(filters)),
  file: (service, filters) => service.exportFinanceReport(asked(filters)),
  choices: (view) => view.currencies.map((one) => ({ value: one, label: one })),
  empty: (view) => !view.lines.length,
  notes: (view, { t }) => (view.lines.some((one) => one.margin == null) ? [t('agencyFigures.finance.mixed')] : []),
  tables(view, { t, day, lang, locale }) {
    const cells = (one) => Object.fromEntries(COLUMNS.map((key) => [key, one[key] == null ? null
      : key === 'percent' ? `${one.percent}%` : formatMoney(one[key], one.currency, locale, { cents: true })]))
    return view.totals.map((total) => ({
      key: total.currency, title: total.currency, first: t('agencyFigures.finance.event'),
      columns: COLUMNS.map((key) => ({ key, label: t(`finance.figures.${key}`) })),
      lines: [
        ...view.lines.filter((one) => one.currency === total.currency).map((one) => ({
          key: one.eventId, name: one.event, notes: [one.date && day(one.date), one.cancelled && t('finance.cancelledEvent')].filter(Boolean), cells: cells(one),
          items: [{ key: 'open', text: t('agencyFigures.finance.open'), note: '', to: { path: `/${lang}/dashboard/events/finance`, query: { eventId: one.eventId } } }],
        })),
        { key: 'total', name: t('agencyFigures.total'), total: true, cells: cells(total), items: [] },
      ],
    }))
  },
}
