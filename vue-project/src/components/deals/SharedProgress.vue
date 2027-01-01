<template>
  <ul v-if="progress.length" class="shared-progress" data-testid="shared-progress">
    <li v-for="(one, i) in progress" :key="i"><b>{{ t(`jobDay.kind.${one.kind}`) }}{{ one.minutes ? `, ${t('jobDay.min', { n: one.minutes })}` : '' }}</b> · {{ momentText(one.at, locale) }}{{ one.note ? ` · ${one.note}` : '' }}{{ one.solved ? ` · ${t('jobDay.solved')}` : '' }}</li>
  </ul>
</template>

<script setup>
/** What the vendor chose to show from the day (VD-54). */
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'

defineProps({ progress: { type: Array, default: () => [] } })
const { t, locale } = useI18n()
</script>

<style scoped>
.shared-progress { display: grid; gap: 4px; margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--mist-2, #ecebe6); color: #22302a; font-size: 14px; list-style: none; }
</style>
