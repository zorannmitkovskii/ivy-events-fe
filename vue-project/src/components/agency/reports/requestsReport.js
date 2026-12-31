/** Requests by source and organizer, all counted by the day the request came (AG-119). */
export const requestsReport = {
  key: 'requests',
  preset: 'year',
  read: (service, { dateFrom, dateTo, choice }) => service.conversion({ from: dateFrom, to: dateTo, source: choice }),
  choices: (view) => view.sources.map((name) => ({ value: name, label: name })),
  empty: (view) => !view.requests.length,
  tables(view, { t, day, lang }) {
    const byId = new Map(view.requests.map((one) => [one.id, one]))
    const columns = ['received', 'offered', 'open', 'won', 'lost', 'percent', 'averageDays'].map((key) => ({ key, label: t(`agencyFigures.requests.${key}`) }))
    const line = (one, name, extra = {}) => ({
      key: one.key ?? name,
      name,
      cells: { ...one, percent: one.percent == null ? null : `${one.percent}%`, averageDays: one.averageDays },
      items: one.requests.map((id) => byId.get(id)).map((request) => ({
        key: request.id,
        text: request.name,
        note: [t(`crm.stage${request.stage}`), t('agencyFigures.requests.came', { day: day(request.received) }),
          request.decided && t('agencyFigures.requests.decided', { day: day(request.decided) })].filter(Boolean).join(' · '),
        to: `/${lang}/agency/pipeline`,
      })),
      ...extra,
    })
    const total = line(view.total, t('agencyFigures.total'), { key: 'total', total: true })
    return [
      { key: 'source', title: t('agencyFigures.requests.bySource'), first: t('crm.source'), columns,
        lines: [...view.bySource.map((one) => line(one, one.name || t('agencyFigures.requests.noSource'))), total] },
      { key: 'organizer', title: t('agencyFigures.requests.byOrganizer'), first: t('agencyFigures.organizer'), columns,
        lines: [...view.byOrganizer.map((one) => line(one, one.name || t(`agencyFigures.${one.key ? 'left' : 'nobody'}`))), total] },
    ]
  },
}
