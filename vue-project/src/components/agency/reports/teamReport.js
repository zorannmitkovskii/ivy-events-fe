/** What each of the team carries in a period (AG-121). An event shared by two stands with both, once in the total. */
export const teamReport = {
  key: 'team',
  preset: 'month',
  needsPeriod: true,
  read: (service, { dateFrom, dateTo }) => service.teamReport({ from: dateFrom, to: dateTo }),
  empty: (view) => !view.lines.length,
  notes: (view, { t }) => (view.undated ? [t('agencyFigures.team.undated', { n: view.undated })] : []),
  tables(view, { t, day, lang }) {
    const events = new Map(view.eventItems.map((one) => [one.id, one]))
    const tasks = new Map(view.taskItems.map((one) => [one.id, one]))
    const names = { NOBODY: t('agencyFigures.team.unassigned'), OTHER: t('agencyFigures.team.others') }
    const items = (line) => [
      ...line.events.map((id) => events.get(id)).map((one) => ({
        key: one.id, text: one.name, note: `${t('agencyFigures.team.event')} · ${day(one.date)}`,
        to: { path: `/${lang}/dashboard/events/overview`, query: { eventId: one.id } },
      })),
      ...line.tasks.map((id) => tasks.get(id)).map((one) => ({
        key: one.id, text: one.title, note: [one.event, t(`agencyFigures.team.${one.late ? 'wasDue' : 'due'}`, { day: day(one.due) })].join(' · '),
        to: { path: `/${lang}/agency/tasks`, query: { event: one.eventId, scope: 'all' } },
      })),
    ]
    const lines = view.lines.map((line) => ({
      key: line.id ?? line.who,
      name: names[line.who] ?? (line.name || '—'),
      notes: line.away.map((one) => t('agencyFigures.team.away', { from: day(one.from), until: day(one.until) })),
      cells: { events: line.who === 'OTHER' ? null : line.events.length, tasks: line.tasks.length, late: line.late, freeDays: line.freeDays },
      items: items(line),
    }))
    const total = { key: 'total', name: t('agencyFigures.total'), total: true, cells: { events: view.events, tasks: view.tasks, late: view.late }, items: [] }
    return [{
      key: 'team', title: t('agencyFigures.team.title'), first: t('agencyFigures.organizer'), lines: [...lines, total],
      columns: ['events', 'tasks', 'late', 'freeDays'].map((key) => ({ key, label: t(`agencyFigures.team.${key}`) })),
    }]
  },
}
