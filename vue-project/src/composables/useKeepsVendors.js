import { computed } from 'vue'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { usePrivileges } from '@/composables/usePrivileges'
import { hasRole } from '@/services/auth.service'

/** Whether the caller works with the agency's own vendors, and with what they charge. A couple or a client never does (AG-84). */
export function useKeepsVendors() {
  const { isOwner } = useAgencyRole()
  const { holds } = usePrivileges()
  return {
    keepsVendors: computed(() => hasRole('AGENCY') || (hasRole('AGENCY_MEMBER') && holds('agency:vendors'))),
    seesPrices: computed(() => isOwner.value || holds('agency:finance')),
  }
}
