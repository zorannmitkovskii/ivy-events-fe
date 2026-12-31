import { useRoute, useRouter } from 'vue-router'
import { getUserId } from '@/services/auth.service'
import { selectEvent } from '@/services/eventSelection.service'
import { unwrapHits, workspaceSearchService } from '@/services/workspaceSearch.service'
import { recentRecords, rememberRecord } from '@/utils/recentRecords.js'
import { agencyRouteFor } from '@/utils/workspaceSearchRoutes.js'

/** The agency's search, the same in its own screens and inside one of its events (AG-125). */
export function useAgencySearch() {
  const route = useRoute()
  const router = useRouter()

  async function search(q) {
    return unwrapHits(await workspaceSearchService.agency(q))
  }

  /** What this person opened before, as they may see it now. */
  async function recent() {
    const refs = recentRecords(getUserId())
    return refs.length ? unwrapHits(await workspaceSearchService.agencyRecent(refs)) : []
  }

  /** An event is selected before it is opened — the event workspace reads it from the store, not the URL. */
  function open(hit) {
    const target = agencyRouteFor(hit, route.params.lang || 'mk')
    if (!target) return
    rememberRecord(getUserId(), hit)
    if (hit.kind === 'EVENT') {
      selectEvent({ id: hit.eventId || hit.id, categoryType: hit.categoryType, status: hit.status })
    }
    router.push(target)
  }

  return { search, recent, open }
}
