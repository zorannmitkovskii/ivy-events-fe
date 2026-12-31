<template>
  <details class="schedule" data-testid="vendor-schedule" @toggle="$event.target.open && !form && load()">
    <summary>{{ t('vendorSchedule.title') }}</summary>
    <p class="hint">{{ t('vendorSchedule.hint') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button v-if="error && !form" type="button" class="btn-secondary" @click="load">{{ t('directory.retry') }}</button>

    <form v-if="form" novalidate @submit.prevent="save">
      <label class="fld"><span>{{ t('vendorSchedule.resource') }}</span>
        <input v-model.trim="form.resourceName" type="text" maxlength="120" :placeholder="t('vendorSchedule.resourceHint')"></label>
      <fieldset>
        <legend>{{ t('vendorSchedule.hours') }}</legend>
        <p class="hint">{{ t('vendorSchedule.hoursHint') }}</p>
        <div v-for="day in form.days" :key="day.day" class="day">
          <label class="day__on"><input v-model="day.on" type="checkbox" :data-testid="`works-${day.day}`"> {{ day.name }}</label>
          <template v-if="day.on">
            <input v-model="day.from" type="time" :aria-label="t('vendorSchedule.from', { day: day.name })">
            <span aria-hidden="true">–</span>
            <input v-model="day.to" type="time" :aria-label="t('vendorSchedule.to', { day: day.name })">
            <small v-if="day.from && day.to && day.to <= day.from">{{ t('vendorSchedule.nextDay') }}</small>
          </template>
        </div>
      </fieldset>
      <div class="around">
        <label v-for="key in ['setupMinutes', 'teardownMinutes', 'travelMinutes']" :key="key" class="fld">
          <span>{{ t(`vendorSchedule.${key}`) }}</span>
          <input v-model.number="form[key]" type="number" min="0" max="1440" step="5" :data-testid="key">
        </label>
        <label class="fld"><span>{{ t('vendorSchedule.dailyJobs') }}</span><input v-model.number="form.dailyJobs" type="number" min="1" max="20"></label>
        <label class="fld"><span>{{ t('vendorSchedule.timezone') }}</span><input v-model.trim="form.timezone" type="text" maxlength="64" list="vendor-zones"></label>
        <datalist id="vendor-zones"><option v-for="zone in ZONES" :key="zone" :value="zone"></option></datalist>
      </div>
      <button type="submit" class="btn-primary" :disabled="saving">{{ t('common.save') }}</button>
      <p v-if="saved" class="saved" role="status">{{ t('vendorSchedule.saved') }}</p>
    </form>
  </details>
</template>

<script setup>
/** When the vendor works and how much time goes around a job; every date check reads it (VD-17). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { vendorAvailabilityService } from '@/services/vendorPortal.service'

const ZONES = ['Europe/Skopje', 'Europe/Belgrade', 'Europe/Tirane', 'Europe/Podgorica', 'Europe/Sofia', 'Europe/Athens']
/** 5 January 2026 was a Monday, the first day of the server's week. */
const MONDAY = Date.UTC(2026, 0, 5)
const DAY_MS = 86400000

const { t, locale } = useI18n()
const form = ref(null)
const error = ref('')
const saving = ref(false)
const saved = ref(false)

const nameOf = (day) => new Date(MONDAY + (day - 1) * DAY_MS).toLocaleDateString(locale.value, { weekday: 'long', timeZone: 'UTC' })

function show(schedule) {
  const hours = new Map((schedule.hours ?? []).map((work) => [work.day, work]))
  form.value = {
    resourceName: schedule.resourceName ?? '',
    timezone: schedule.timezone || 'Europe/Skopje',
    setupMinutes: schedule.setupMinutes ?? 0,
    teardownMinutes: schedule.teardownMinutes ?? 0,
    travelMinutes: schedule.travelMinutes ?? 0,
    dailyJobs: schedule.dailyJobs ?? 1,
    days: [1, 2, 3, 4, 5, 6, 7].map((day) => ({
      day, name: nameOf(day), on: hours.has(day),
      from: hours.get(day)?.from?.slice(0, 5) ?? '09:00', to: hours.get(day)?.to?.slice(0, 5) ?? '17:00',
    })),
  }
}

async function load() {
  error.value = ''
  try {
    show((await vendorAvailabilityService.schedule())?.data ?? {})
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function save() {
  if (saving.value) return
  saving.value = true
  saved.value = false
  error.value = ''
  const { days, ...rest } = form.value
  try {
    show((await vendorAvailabilityService.saveSchedule({
      ...rest,
      resourceName: rest.resourceName || null,
      hours: days.filter((day) => day.on).map(({ day, from, to }) => ({ day, from, to })),
    }))?.data ?? {})
    saved.value = true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.schedule { margin-top: 24px; padding: 14px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.schedule summary { display: flex; align-items: center; min-height: 44px; cursor: pointer; font-weight: 600; }
.schedule form { display: grid; gap: 16px; }
.schedule .btn-primary { justify-self: start; min-height: 44px; }
.hint { margin: 0 0 10px; color: var(--ink-2); font-size: 14px; }
.error { color: var(--rose-ink, #a4312a); }
.saved { margin: 0; color: var(--ivy); font-weight: 600; }
fieldset { margin: 0; padding: 0; border: 0; }
legend { padding: 0; font-weight: 600; }
.day { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 48px; border-top: 1px solid var(--line); }
.day__on { display: flex; align-items: center; gap: 8px; flex: 0 0 150px; min-height: 44px; }
.day small { color: var(--ink-2); }
.around { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; align-items: end; }
.fld { display: grid; gap: 4px; font-size: 14px; }
input:not([type='checkbox']) { box-sizing: border-box; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.fld input { width: 100%; }
</style>
