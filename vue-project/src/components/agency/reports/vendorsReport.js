/** Vendors of one kind side by side (AG-122). Currencies stay apart; what the team wrote about them is not here. */
const asked = ({ dateFrom, dateTo, choice }) => ({ from: dateFrom, to: dateTo, category: choice })

export const vendorsReport = {
  key: 'vendors',
  preset: 'all',
  mustChoose: true,
  read: (service, filters) => service.vendorReport(asked(filters)),
  file: (service, filters) => service.exportVendorReport(asked(filters)),
  chosen: (view) => view.category,
  choices: (view, { t }) => view.categories.map((type) => ({ value: type, label: t(`vendorType.${type}`) })),
  empty: (view) => !view.lines.length,
  tables(view, { t, day, money, lang }) {
    const items = new Map(view.items.map((one) => [one.id, one]))
    const lines = view.lines.map((line) => ({
      key: line.key,
      name: line.name,
      cells: {
        completed: line.completed, ahead: line.ahead, cancelled: line.cancelled, agreed: money(line.agreed), paid: money(line.paid),
        rating: line.rating == null ? null : t('agencyFigures.vendors.ratingOf', { rating: line.rating, n: line.ratedEvents }, line.ratedEvents),
      },
      items: line.items.map((id) => items.get(id)).map((one) => ({
        key: one.id, text: [one.event, one.service].filter(Boolean).join(' · '),
        note: [t(`agencyFigures.vendors.outcome.${one.outcome}`), one.date && day(one.date),
          one.agreed != null && one.currency && t('agencyFigures.vendors.agreedOf', { amount: money({ [one.currency]: one.agreed }) }),
          one.paid != null && one.currency && t('agencyFigures.vendors.paidOf', { amount: money({ [one.currency]: one.paid }) })].filter(Boolean).join(' · '),
        to: { path: `/${lang}/dashboard/events/overview`, query: { eventId: one.eventId } },
      })),
    }))
    return [{
      key: 'vendors', title: view.category ? t(`vendorType.${view.category}`) : '', first: t('agencyFigures.vendors.vendor'), lines,
      columns: ['completed', 'ahead', 'cancelled', 'agreed', 'paid', 'rating'].map((key) => ({ key, label: t(`agencyFigures.vendors.${key}`) })),
    }]
  },
}
