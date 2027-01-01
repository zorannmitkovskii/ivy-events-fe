<template>
  <section v-if="seen && (seen.jobs || seen.due)" class="card day" aria-labelledby="day-title" data-testid="day-priorities">
    <template v-if="seen.jobs">
      <div class="day__head">
        <h3 id="day-title">{{ day === today ? t('dayPlan.today') : formatDay(day, locale) }}</h3>
        <label>{{ t('dayPlan.pick') }}<input v-model="day" type="date" required /></label>
      </div>
      <ol class="week">
        <li v-for="one in seen.week" :key="one.day">
          <button type="button" :class="{ full: one.confirmed, held: !one.confirmed && one.held }" :aria-pressed="one.day === day" @click="day = one.day">
            <b>{{ formatDay(one.day, locale, { withYear: false }) }}</b>
            <small>{{ busyText(one) }}</small>
          </button>
        </li>
      </ol>
      <ul v-if="seen.jobs.length" class="lines" data-testid="day-jobs">
        <li v-for="job in seen.jobs" :key="job.bookingId" class="line">
          <RouterLink class="link" :to="jobLink(job)"><b>{{ job.title || t('deals.booking') }}</b><small>{{ termText(job.startsAt, job.endsAt, locale) }}</small></RouterLink>
          <span :class="['pill', job.confirmed ? 'green' : 'amber']">{{ t(`vendorWork.booking.${job.confirmed ? 'CONFIRMED' : 'HELD'}`) }}</span>
        </li>
      </ul>
      <p v-else class="empty">{{ t('dayPlan.free') }} <RouterLink :to="{ name: 'vendor.calendar' }">{{ t('dayPlan.addJob') }}</RouterLink></p>
    </template>
    <template v-if="seen.due">
      <h3 :id="seen.jobs ? undefined : 'day-title'" class="day__due">{{ t('dayPlan.due') }}</h3>
      <ul v-if="seen.due.length" class="lines" data-testid="day-due">
        <li v-for="(one, index) in seen.due" :key="index" class="line">
          <component :is="dueLink(one) ? 'RouterLink' : 'span'" class="link" :to="dueLink(one)"><b>{{ one.title || t('deals.booking') }} · {{ formatMoney(one.amount, one.currency, locale) }}</b><small>{{ dayText(one.dueDate, locale) }}</small></component>
          <span v-if="one.late" class="pill red">{{ t('vendorWork.home.late') }}</span>
        </li>
      </ul>
      <p v-else class="empty">{{ t('dayPlan.noDue') }}</p>
    </template>
  </section>
  <p v-else-if="error" class="error" role="alert">{{ error }}</p>
</template>

<script setup>
/** One day of the business: what is on it, how full the days after it are, and what is to be collected (VD-61). */
import { ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'
import { usePrivileges } from '@/composables/usePrivileges'
import { getErrorMessage } from '@/services/apiError'
import { vendorNumbersService } from '@/services/vendorNumbers.service'
import { formatDay, formatMoney } from '@/utils/agencyFormat.js'
import { skopjeDay } from '@/utils/skopjeDay'
import { termText } from '@/utils/termText'

const { t, locale } = useI18n()
const { can } = usePrivileges()
const router = useRouter()
const today = skopjeDay()
const day = ref(today)
const seen = ref(null)
const error = ref('')

const jobLink = (job) => ({ name: 'vendor.job', params: { lang: locale.value, bookingId: job.bookingId } })
/** The amounts live with the request they were agreed on. */
function dueLink(one) {
  return one.inquiryId && can('vendor:inquiries') && router.hasRoute('vendor.inbox') ? { name: 'vendor.inbox', query: { inquiry: one.inquiryId } } : null
}
const busyText = (one) => [one.confirmed && t('dayPlan.confirmed', { n: one.confirmed }), one.held && t('dayPlan.held', { n: one.held })].filter(Boolean).join(', ') || t('dayPlan.open')

watch(day, async (asked) => {
  if (!asked) return
  try {
    const found = await vendorNumbersService.priorities(asked)
    if (asked !== day.value) return
    seen.value = found
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}, { immediate: true })
</script>

<style scoped src="../../agency/agency-panels.css"></style>
<style scoped>
.day { margin-top: 18px; }
.day h3 { margin: 0; font-size: 19px; }
.day .day__due { margin-top: 20px; }
.day__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.day__head label { display: flex; align-items: center; gap: 8px; color: var(--ink-3); font-size: 13px; }
.day__head input { min-height: 44px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: inherit; font: inherit; }
.week { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 8px; margin: 12px 0; padding: 0; list-style: none; }
.week button { display: grid; gap: 2px; width: 100%; height: 100%; min-height: 56px; padding: 8px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.week button.full { background: var(--mist); }
.week button.held { border-style: dashed; }
.week button[aria-pressed='true'] { border-color: var(--ivy); box-shadow: inset 0 0 0 1px var(--ivy); }
.week small { color: var(--ink-2); font-size: 12px; }
.link { min-width: 0; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
a.link:hover b { text-decoration: underline; }
.error { color: var(--rose-ink); }
</style>
