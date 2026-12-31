<template>
  <DashShell>
    <template #side="{ close }">
      <AgencySidebarNav @close="close" />
    </template>

    <template #top="{ toggle }">
      <!-- No quick action here: the Agency-Organizer design puts "new event" /
           "new task" in the page heading of the screens it belongs to, and a
           second copy in the bar read as two different buttons. -->
      <DashTopBar current="agency" workspace-notifications @toggle="toggle">
        <template #search>
          <WorkspaceSearch :search="search" :recent="recent" :placeholder="t('dash.searchAgency')" @select="open" />
        </template>
      </DashTopBar>
      <WorkspaceStrip kind="agency" :agency="workspaceHeader.agency" />
    </template>

    <router-view />
  </DashShell>
</template>

<script setup>
/**
 * The agency console shell (IVY-1401).
 *
 * <p>The agency screens were the only signed-in area without one. That is what
 * made the dashboard's tile grid load-bearing: with no sidebar, the tiles were
 * the navigation, and the redesign's claim that they duplicated it was simply
 * wrong. With a shell they are free to go.
 */
import { useI18n } from 'vue-i18n'
import DashShell from '@/components/dashboard/shell/DashShell.vue'
import DashTopBar from '@/components/dashboard/shell/DashTopBar.vue'
import WorkspaceStrip from '@/components/dashboard/shell/WorkspaceStrip.vue'
import { workspaceHeader } from '@/store/workspaceHeader.store'
import WorkspaceSearch from '@/components/dashboard/shell/WorkspaceSearch.vue'
import AgencySidebarNav from '@/components/layout/AgencySidebarNav.vue'
import { useAgencySearch } from '@/composables/useAgencySearch'

const { t } = useI18n()
const { search, recent, open } = useAgencySearch()
</script>
