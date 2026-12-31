<template>
  <section v-if="waiting.length" class="card s-card-pad terms" role="status" data-testid="unconfirmed-terms">
    <h2>{{ t('serviceBooking.unconfirmed') }}</h2>
    <ul><li v-for="row in waiting" :key="row.id"><b>{{ row.vendorName }}</b> · {{ row.service }}: {{ t(`serviceBooking.state.${row.state}`) }}<template v-if="row.date">, {{ bookingTerm(row, locale) }}</template></li></ul>
    <router-link :to="{ name: 'dashboard.quotes', params: { lang: locale } }">{{ t('serviceBooking.toVendors') }}</router-link>
  </section>
</template>

<script setup>
/** Which of the agency's own vendors cannot be counted on yet, beside the event's plan (AG-86). Asks nothing for a couple. */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useKeepsVendors } from '@/composables/useKeepsVendors'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { bookingTerm } from '@/utils/bookingTerm'

const props = defineProps({ eventId: { type: String, default: '' } })
const { t, locale } = useI18n()
const { keepsVendors } = useKeepsVendors()
const rows = ref([])
const waiting = computed(() => rows.value.filter((row) => !['CONFIRMED', 'CANCELLED'].includes(row.state)))

watch([() => props.eventId, keepsVendors], async ([id, keeps]) => {
  rows.value = []
  if (!id || !keeps) return
  // Its own page says when it cannot be read; here it only adds to the plan.
  const found = await agencyVendorsService.taken(id).catch(() => [])
  if (id === props.eventId) rows.value = found
}, { immediate: true })
</script>

<style scoped>
.terms { padding: 16px 18px; border-left: 4px solid var(--gold, #b08a3e); }
h2 { margin: 0 0 6px; font-size: 16px; }
ul { margin: 0 0 6px; padding: 0 0 0 18px; }
li { overflow-wrap: anywhere; }
a { display: inline-flex; min-height: 44px; align-items: center; text-decoration: underline; }
</style>
