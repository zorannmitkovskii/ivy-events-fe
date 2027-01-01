<template>
  <nav class="report-tabs" :aria-label="t('agencyFigures.tabs')">
    <RouterLink v-for="one in REPORTS" :key="one.name" :to="{ name: one.name, params: { lang } }" :class="['btn', 'btn-sm', one.name === current ? 'current' : 'btn-ghost']"
      :aria-current="one.name === current ? 'page' : undefined">{{ t(one.label) }}</RouterLink>
  </nav>
</template>

<script setup>
/** The agency's reports, one next to another. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

const REPORTS = [
  { name: 'agency.reports', label: 'agencyFigures.events' },
  { name: 'agency.reports.requests', label: 'agencyFigures.requests.tab' },
  { name: 'agency.reports.team', label: 'agencyFigures.team.tab' },
  { name: 'agency.reports.vendors', label: 'agencyFigures.vendors.tab' },
  { name: 'agency.reports.finance', label: 'agencyFigures.finance.tab' },
]
defineProps({ current: { type: String, required: true } })

const { t } = useI18n()
const route = useRoute()
const lang = computed(() => route?.params?.lang || 'mk')
</script>

<style scoped>
.report-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.current {
  background: var(--ivy);
  color: var(--on-ivy);
}
</style>
