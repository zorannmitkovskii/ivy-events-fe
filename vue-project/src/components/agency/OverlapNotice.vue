<template>
  <div v-if="clashes.length" class="overlap" role="alert" data-testid="overlap">
    <p>{{ t('scheduleOverlap.title') }}</p>
    <ul>
      <li v-for="one in clashes" :key="one.id">{{ t(`scheduleOverlap.reason.${one.reason}`) }}: {{ when(one) }}<template v-if="one.reason !== 'ABSENCE'"> · {{ one.event || t('scheduleOverlap.hidden') }}</template></li>
    </ul>
    <label>
      <span>{{ t('scheduleOverlap.why') }}</span>
      <input :value="modelValue" class="input" type="text" maxlength="300" data-testid="overlap-reason" @input="emit('update:modelValue', $event.target.value)" />
    </label>
    <p class="small">{{ t('scheduleOverlap.hint') }}</p>
  </div>
</template>

<script setup>
/** The terms in the way of the one being saved, and why it is kept all the same (AG-60). */
import { useI18n } from 'vue-i18n'
import { plusDays } from '@/utils/agencyCalendar'
import { dayText } from '@/composables/useAdminNames'

defineProps({ clashes: { type: Array, default: () => [] }, modelValue: { type: String, default: '' } })
const emit = defineEmits(['update:modelValue'])
const { t, locale } = useI18n()

/** From one midnight to another is whole days. */
function when({ day, from, untilDay, until }) {
  const date = dayText(day, locale.value)
  if (from !== '00:00' || until !== '00:00' || untilDay <= day) return `${date}, ${from}–${until}`
  const last = plusDays(untilDay, -1)
  return last > day ? `${date} – ${dayText(last, locale.value)}` : `${date}, ${t('scheduleOverlap.wholeDay')}`
}
</script>

<style scoped>
.overlap { grid-column: 1 / -1; padding: 12px 14px; border: 1px solid var(--rose-ink); border-radius: 10px; color: var(--ink); font-size: 14px; }
.overlap p { margin: 0; font-weight: 600; }
.overlap ul { margin: 6px 0 12px; padding-left: 18px; }
.overlap li { overflow-wrap: anywhere; }
.overlap label { display: grid; gap: 6px; font-weight: 600; }
.overlap .input { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; font-weight: 400; }
.overlap .small { margin-top: 6px; color: var(--ink-3); font-size: 13px; font-weight: 400; }
</style>
