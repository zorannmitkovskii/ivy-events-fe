/**
 * Where each figure on the agency board leads: the list it was counted from,
 * already filtered the same way (AG-43). The board counts events that are
 * active and not past, so every list link carries that filter too.
 */
export function boardLinks(lang, isOwner) {
  const to = (path, query) => `/${lang}/agency/${path}?${new URLSearchParams(query)}`
  const tasks = (when) => to('tasks', { when, event: 'ACTIVE', scope: isOwner ? 'all' : 'mine' })
  return {
    active: to('events', { focus: 'UPCOMING' }),
    today: to('events', { focus: 'UPCOMING', withinDays: 0 }),
    soon: (days) => to('events', { focus: 'UPCOMING', withinDays: days }),
    risk: to('events', { focus: 'RISK' }),
    overBudget: to('events', { focus: 'OVER_BUDGET' }),
    drafts: to('events', { status: 'DRAFT' }),
    overdue: tasks('overdue'),
    week: tasks('week'),
  }
}
