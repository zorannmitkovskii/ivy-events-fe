<template>
  <section class="card" aria-labelledby="capacity-title" data-testid="capacity">
    <h3 id="capacity-title">{{ t('capacityUse.title') }}</h3>
    <p class="lede">{{ t('capacityUse.hint') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-else-if="seen">
      <p v-if="seen.every((one) => one.available == null)" class="lede">{{ t('capacityUse.noHours') }} <RouterLink :to="{ name: 'vendor.calendar' }">{{ t('capacityUse.setHours') }}</RouterLink></p>
      <details v-for="one in seen" :key="one.resourceId || 'all'" class="load">
        <summary>
          <b>{{ one.name }}</b>
          <span>{{ one.percent == null ? t('vendorWork.insights.noData') : `${one.percent}%` }}</span>
          <small>{{ detail(one) }}</small>
          <i v-if="one.percent != null" aria-hidden="true"><em :style="{ width: `${Math.min(one.percent, 100)}%` }"></em></i>
        </summary>
        <ul v-if="one.jobs.length" class="lines">
          <li v-for="job in one.jobs" :key="job.bookingId" class="line">
            <RouterLink :to="{ name: 'vendor.job', params: { lang: locale, bookingId: job.bookingId } }"><b>{{ job.title || t('deals.booking') }}</b><small>{{ termText(job.startsAt, job.endsAt, locale) }}</small></RouterLink>
            <span v-if="job.held" class="pill amber">{{ t('vendorWork.booking.HELD') }}</span>
          </li>
        </ul>
        <p v-else class="lede">{{ t('capacityUse.noJobs') }}</p>
      </details>
    </template>
  </section>
</template>

<script setup>
/** Confirmed hours beside the hours there were to give, by person and hall (VD-64). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { vendorNumbersService } from '@/services/vendorNumbers.service'
import { termText } from '@/utils/termText'

const props = defineProps({ from: { type: String, required: true }, to: { type: String, required: true } })
const { t, locale } = useI18n()
const seen = ref(null)
const error = ref('')

const hours = (minutes) => Math.round(minutes / 6) / 10
const detail = (one) => [
  one.available == null ? t('capacityUse.confirmed', { n: hours(one.confirmed) }) : t('capacityUse.ofHours', { n: hours(one.confirmed), all: hours(one.available) }),
  one.held && t('capacityUse.held', { n: hours(one.held) }),
].filter(Boolean).join(' · ')

watch(() => [props.from, props.to], async ([from, to]) => {
  try {
    const found = await vendorNumbersService.capacity(from, to)
    if (from !== props.from || to !== props.to) return
    seen.value = found ?? []
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}, { immediate: true })
</script>

<style scoped src="../../agency/agency-panels.css"></style>
<style scoped src="./numbers.css"></style>
<style scoped>
.load { border-top: 1px solid var(--line); }
.load summary { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 12px 0; cursor: pointer; }
.load summary b { overflow-wrap: anywhere; }
.load summary span { font-weight: 700; }
.load summary small { grid-column: 1 / -1; color: var(--ink-3); font-size: 13px; }
.load summary i { grid-column: 1 / -1; height: 6px; margin-top: 4px; border-radius: 6px; background: var(--line); overflow: hidden; }
.load summary em { display: block; height: 100%; background: var(--moss); }
.line a { min-width: 0; color: inherit; overflow-wrap: anywhere; }
</style>
