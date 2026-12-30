import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { isDraftEvent, isRunningEvent } from '@/utils/agencyFormat.js'

const DATE = /^\d{4}-\d{2}-\d{2}$/
/** Bars drawn: a year of months. */
const MONTHS_SHOWN = 12

const sum = (rows, field) => rows.reduce((total, row) => total + (Number(row[field]) || 0), 0)

/** Per currency; null when no event holds an amount, which is not the same as zero. */
function totals(rows, field) {
  const known = rows.filter((row) => row[field] != null)
  if (!known.length) return null
  const byCurrency = new Map()
  for (const row of known) byCurrency.set(row.currency || '', (byCurrency.get(row.currency || '') || 0) + Number(row[field]))
  // Events with a budget still untouched add a zero in their currency; it says nothing next to a real sum.
  const amounts = [...byCurrency].map(([currency, amount]) => ({ currency, amount }))
  const real = amounts.filter((one) => one.amount !== 0)
  return real.length ? real : amounts.slice(0, 1)
}

/** Every figure of the report, from the rows and nothing else: the same rows the list and the file hold (AG-118). */
export function reportOf(rows) {
  const running = rows.filter(isRunningEvent)
  const answered = sum(rows, 'confirmedCount') + sum(rows, 'declinedCount')
  const invited = answered + sum(rows, 'awaitingCount')
  const months = new Map()
  for (const { date } of rows) if (date) months.set(date.slice(0, 7), (months.get(date.slice(0, 7)) || 0) + 1)
  return {
    events: rows.length,
    active: running.length,
    drafts: rows.filter(isDraftEvent).length,
    overdue: sum(running, 'overdueTasks'),
    answered,
    invited,
    rate: invited ? Math.round((answered * 100) / invited) : null,
    spent: totals(rows, 'spentBudget'),
    planned: totals(rows, 'plannedBudget'),
    undated: rows.filter((row) => !row.date).length,
    months: [...months].sort(([a], [b]) => a.localeCompare(b)).slice(-MONTHS_SHOWN).map(([month, count]) => ({ month, count })),
  }
}

/** The report's period and lead, kept in the address, and the rows they select. */
export function useAgencyReport() {
  const route = useRoute()
  const router = useRouter()
  const asked = route.query ?? {}
  const day = (value) => (DATE.test(value ?? '') ? value : '')
  const filters = reactive({ dateFrom: day(asked.dateFrom), dateTo: day(asked.dateTo), leadId: typeof asked.leadId === 'string' ? asked.leadId : '' })

  const rows = ref([])
  const leads = ref([])
  const loading = ref(true)
  const error = ref('')
  const backwards = computed(() => Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo))
  /** What the list and the file are asked for: exactly what the figures were counted from. */
  const query = computed(() => Object.fromEntries(Object.entries(filters).filter(([, value]) => value)))

  let latest = 0
  async function load() {
    if (backwards.value) return
    const mine = ++latest
    loading.value = true
    error.value = ''
    try {
      const response = await agencyWorkspaceService.events(query.value)
      if (mine !== latest) return
      const data = response?.data?.data ?? response?.data ?? {}
      rows.value = data.rows ?? []
      leads.value = data.organizers ?? leads.value
    } catch (failure) {
      if (mine === latest) error.value = getErrorMessage(failure)
    } finally {
      if (mine === latest) loading.value = false
    }
  }
  watch(filters, () => {
    if (backwards.value) return
    router.replace({ query: query.value })
    load()
  })

  return { filters, query, rows, leads, loading, error, backwards, load, report: computed(() => reportOf(rows.value)) }
}
