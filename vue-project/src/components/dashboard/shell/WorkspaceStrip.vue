<template>
  <div v-if="{ agency, personal: event, vendor }[kind]" class="strip" :class="`strip--${kind}`" data-testid="workspace-strip">
    <router-link v-if="kind === 'agency' && event" class="strip__back" :to="back" data-testid="strip-back">
      <span aria-hidden="true">←</span> {{ t('workspaceStrip.back') }}
    </router-link>
    <span class="strip__kind">{{ t(`workspaceStrip.${kind}`) }}</span>
    <router-link v-if="kind === 'agency'" class="strip__agency" :to="`/${lang}/agency/dashboard`" data-testid="strip-agency">{{ agency }}</router-link>
    <b v-if="kind === 'vendor'" class="strip__event">{{ vendor }}</b>
    <span v-if="kind === 'vendor' && status">{{ status }}</span>
    <b v-if="event" class="strip__event">{{ event }}</b>
    <span v-if="event && kind === 'agency'" class="strip__lead">
      {{ lead ? t('workspaceStrip.lead', { name: lead }) : t('workspaceStrip.noLead') }}
    </span>
  </div>
</template>

<script setup>
/** Whose work is on screen: the agency, the event and who leads it, or a personal event (AG-125). */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { eventsQuery } from '@/utils/agencyEventsQuery'

defineProps({
  /** agency, personal or vendor */
  kind: { type: String, required: true },
  agency: { type: String, default: '' },
  event: { type: String, default: '' },
  vendor: { type: String, default: '' },
  /** Where the vendor's profile stands, in words. */
  status: { type: String, default: '' },
  lead: { type: String, default: '' },
})

const { t } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
/** The list as it was left: its filters and page. */
const back = computed(() => ({ path: `/${lang.value}/agency/events`, query: eventsQuery() }))
</script>

<style scoped>
.strip { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-width: 0; padding: 8px 28px; border-bottom: 1px solid var(--line); background: var(--mist-2); color: var(--ink-2); font-size: 14px; }
.strip > * { min-width: 0; overflow-wrap: anywhere; }
.strip__kind { padding: 2px 8px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); font-size: 12.5px; }
.strip--agency .strip__kind { border-color: var(--ivy); color: var(--ink); }
.strip__back, .strip__agency { display: inline-flex; align-items: center; gap: 4px; min-height: 28px; color: var(--ink); text-decoration: underline; }
.strip__event { color: var(--ink); }
/* On a computer the side menu already says whose profile this is. */
@media (min-width: 861px) {
  .strip--vendor { display: none; }
}
@media (max-width: 860px) {
  .strip { padding: 6px 16px; }
  .strip__back, .strip__agency { min-height: 40px; }
}
</style>
