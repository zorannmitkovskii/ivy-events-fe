/** An event's budget as the server keeps it: the sums come from the items and their payments (AG-91). */
export function budgetStub(state) {
  const sum = (list, key) => list.reduce((all, one) => all + (one[key] ?? 0), 0)
  const overview = () => {
    const items = state.items.map((item) => {
      const paid = sum(item.payments, 'amount')
      return { ...item, paid, debt: Math.max((item.agreed ?? 0) - paid, 0) }
    })
    const plan = state.budget?.amount ?? 0
    const allocated = items.reduce((all, item) => all + (item.agreed ?? item.planned ?? 0), 0)
    const dearer = items.filter((item) => item.planned != null && item.agreed > item.planned)
    const unplanned = items.filter((item) => item.planned == null && item.agreed)
    const overBy = Math.max(allocated - plan, 0)
    const overruns = [
      dearer.length && { reason: 'AGREED_OVER_PLANNED', amount: sum(dearer, 'agreed') - sum(dearer, 'planned'), items: dearer.map((one) => one.id) },
      overBy && unplanned.length && { reason: 'NOT_PLANNED', amount: sum(unplanned, 'agreed'), items: unplanned.map((one) => one.id) },
    ].filter(Boolean)
    return { budgetId: state.budget ? 'b-1' : null, name: state.budget?.name, currency: state.budget?.currency, plan, allocated,
      agreed: sum(items, 'agreed'), paid: sum(items, 'paid'), unallocated: Math.max(plan - allocated, 0), overBy, debt: sum(items, 'debt'), overruns, items }
  }
  const summary = () => {
    const now = overview()
    return { id: 'b-1', amount: now.plan, remainAmount: now.plan - now.agreed, currency: now.currency,
      expensesByCategory: now.agreed ? [{ category: 'VENUE', totalAmount: now.agreed, expenses: [] }] : [] }
  }

  /** The answer to a budget request, or undefined when it is about something else. */
  return (method, path, body) => {
    if (path === '/budgets/summary') return summary()
    if (path === '/budgets' && method === 'POST') { state.budget = body; return { id: 'b-1' } }
    if (path.startsWith('/budgets/') && method === 'PUT') { Object.assign(state.budget, body); return { id: 'b-1' } }
    const [, id, payments, paymentId] = path.match(/^\/budget-items(?:\/([^/]+))?(?:\/(payments))?(?:\/([^/]+))?$/) ?? []
    if (!path.startsWith('/budget-items')) return undefined
    const item = state.items.find((one) => one.id === id)
    if (method === 'POST' && payments) { if (!item.payments.some((one) => one.id === body.id)) item.payments.push(body) }
    else if (method === 'DELETE' && payments) item.payments = item.payments.filter((one) => one.id !== paymentId)
    else if (method === 'POST') state.items.push({ id: `i-${state.items.length}`, fromBooking: false, overdue: false, ...body.item, payments: body.paid ? [{ id: 'p-0', kind: 'FINAL', amount: body.paid }] : [] })
    else if (method === 'PUT') Object.assign(item, body)
    else if (method === 'DELETE') state.items = state.items.filter((one) => one !== item)
    return overview()
  }
}
