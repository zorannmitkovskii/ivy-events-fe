<template>
  <ul v-if="instalments.length">
    <li v-for="one in instalments" :key="one.id" data-testid="instalment">
      <p class="split"><b>{{ one.label }}</b><span>{{ money(one.amount, one.currency) }}</span></p>
      <p class="quiet">{{ t('finance.dueOn', { date: dayText(one.dueDate, locale) }) }}</p>
      <p :class="one.overdue ? 'late' : one.state === 'PAID' ? 'seen' : 'quiet'">{{ state(one) }}</p>
    </li>
  </ul>
</template>

<script setup>
/** The instalments as both sides see them: due, partly paid, paid or cancelled (AG-93, AG-98, VD-57). */
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'
import { useFinance } from '@/composables/useFinance'

defineProps({ instalments: { type: Array, required: true } })
const { t, locale } = useI18n()
const { money } = useFinance()

function state(one) {
  if (one.state !== 'PENDING') return t(`finance.states.${one.state}`)
  const left = one.paid > 0 ? t('finance.partly', { paid: money(one.paid, one.currency), left: money(one.left, one.currency) }) : ''
  return [one.overdue && t('finance.states.OVERDUE'), left || (!one.overdue && t('finance.states.PENDING'))].filter(Boolean).join(' · ')
}
</script>

<style scoped src="./finance-lists.css"></style>
