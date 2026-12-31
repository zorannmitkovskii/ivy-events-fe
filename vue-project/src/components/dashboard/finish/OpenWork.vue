<template>
  <div class="open-work" data-testid="open-work">
    <template v-if="state.tasks.length">
      <b>{{ t('eventFinish.tasks', { n: state.tasks.length }) }}</b>
      <ul><li v-for="task in state.tasks.slice(0, SHOWN)" :key="task.id">{{ task.title }}<template v-if="task.date"> · {{ dayText(task.date, locale) }}</template></li>
        <li v-if="state.tasks.length > SHOWN">{{ t('eventFinish.more', { n: state.tasks.length - SHOWN }) }}</li></ul>
    </template>
    <template v-if="state.services.length">
      <b>{{ t('eventFinish.services', { n: state.services.length }) }}</b>
      <ul><li v-for="(one, i) in state.services" :key="i">{{ one.vendor }} · {{ one.service }} ({{ t(`eventFinish.service.${one.status}`) }})</li></ul>
    </template>
  </div>
</template>

<script setup>
/** Tasks not done and services not brought to an end (AG-108). */
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'

const SHOWN = 8
defineProps({ state: { type: Object, required: true } })
const { t, locale } = useI18n()
</script>

<style scoped>
.open-work { display: grid; gap: 6px; }
ul { margin: 0; padding-left: 20px; }
li { overflow-wrap: anywhere; }
</style>
