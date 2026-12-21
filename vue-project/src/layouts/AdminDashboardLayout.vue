<template>
  <DashShell>
    <template #side="{ close }">
      <AdminSidebarNav @close="close" />
    </template>

    <template #top="{ toggle }">
      <!-- The bell of what is addressed to the administrators, such as a
           vendor waiting for approval; not the per-event one. -->
      <DashTopBar
        :current="current"
        :search-hint="t('dash.searchAdmin')"
        workspace-notifications
        @toggle="toggle"
      />
    </template>

    <router-view />
  </DashShell>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import DashShell from '@/components/dashboard/shell/DashShell.vue'
import DashTopBar from '@/components/dashboard/shell/DashTopBar.vue'
import AdminSidebarNav from '@/components/layout/AdminSidebarNav.vue'
import { adminSectionFor } from '@/components/layout/adminSections.js'

const { t } = useI18n()
const route = useRoute()

/** Each group of screens is a tab in the top bar, with its own sidebar (IVY-912). */
const current = computed(() => adminSectionFor(route.path).key)
</script>
