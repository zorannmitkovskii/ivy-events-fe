<template>
  <section v-if="kind" :class="['vendor-plan-banner', kind]" data-testid="vendor-plan-banner" role="status">
    <p>{{ text }}</p>
    <RouterLink v-if="route.name !== 'vendor.plan'" class="btn btn-primary btn-sm" :to="{ name: 'vendor.plan' }">
      {{ t('vendorPlan.banner.pay') }}
    </RouterLink>
  </section>
</template>

<script setup>
/**
 * TD-12 §5: the plan's banner across the portal — 7 days before the end, in
 * GRACE (red, with the day it will be hidden) and while HIDDEN. Members who
 * may not see the plan get no plan (403) and so no banner.
 */
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { daysUntil, useVendorPlan } from '@/composables/useVendorPlan'
import { usePrivileges } from '@/composables/usePrivileges'

const { t, locale } = useI18n()
const route = useRoute()
const { plan, banner, load } = useVendorPlan()
const { can } = usePrivileges()

onMounted(() => {
  if (can('vendor:settings')) load()
})

const kind = computed(() => banner.value)

const LOCALES = { mk: 'mk-MK', sq: 'sq-AL', en: 'en-GB' }
const day = (iso) => (iso ? new Date(iso).toLocaleDateString(LOCALES[locale.value] || 'mk-MK',
  { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Skopje' }) : '')

const text = computed(() => {
  const p = plan.value
  if (kind.value === 'hidden') return t('vendorPlan.banner.hidden')
  if (kind.value === 'grace') return t('vendorPlan.banner.grace', { date: day(p.graceEndsAt) })
  return t('vendorPlan.banner.ending', { days: Math.max(daysUntil(p.paidUntil) ?? 0, 0), date: day(p.paidUntil) })
})
</script>

<style scoped>
.vendor-plan-banner {
  display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
  margin: 0 0 16px; padding: 12px 16px; border-radius: 12px; border: 1px solid;
}
.vendor-plan-banner p { margin: 0; font-weight: 600; }
.ending { background: #fff8e6; border-color: #f0d28a; color: #7a5a12; }
.grace, .hidden { background: #fdecee; border-color: #f2b8bf; color: #8a1020; }
</style>
