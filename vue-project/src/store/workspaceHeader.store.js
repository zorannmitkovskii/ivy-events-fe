import { reactive } from 'vue'
import { onAccountChange } from '@/services/accountState'

/** Whose work is on screen, for the strip under the top bar; the sidebars read it from the server and put it here (AG-125). */
export const workspaceHeader = reactive({ agency: '', event: '', lead: '' })

export function showWorkspace({ agency = '', event = '', lead = '' } = {}) {
  Object.assign(workspaceHeader, { agency, event, lead })
}

onAccountChange(showWorkspace)
