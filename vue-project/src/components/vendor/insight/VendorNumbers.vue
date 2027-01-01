<template>
  <div class="numbers">
    <form class="period" @submit.prevent>
      <label>{{ t('requestPath.from') }}<input v-model="from" type="date" :max="to" required data-testid="numbers-from" /></label>
      <label>{{ t('requestPath.to') }}<input v-model="to" type="date" :min="from" required data-testid="numbers-to" /></label>
    </form>
    <template v-if="from && to && from <= to">
      <RequestPath :from="from" :to="to" />
    </template>
  </div>
</template>

<script setup>
/** The vendor's figures for one period, all read by the same two days. */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import RequestPath from '@/components/vendor/insight/RequestPath.vue'
import { daysFrom, skopjeDay } from '@/utils/skopjeDay'

const { t } = useI18n()
const to = ref(skopjeDay())
const from = ref(daysFrom(to.value, -89))
</script>

<style scoped>
.numbers { display: grid; gap: 16px; margin-top: 22px; }
.period { display: flex; flex-wrap: wrap; gap: 14px; }
.period label { display: flex; align-items: center; gap: 8px; color: var(--ink-2); font-size: 14px; }
.period input { min-height: 44px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: inherit; font: inherit; }
</style>
