<template>
  <section class="card today" aria-labelledby="agency-today">
    <h2 id="agency-today">{{ t('agencyWork.todayStrip.title') }}</h2>
    <ul>
      <li v-for="item in items" :key="item.key">
        <RouterLink :to="item.to" :class="['line', item.count ? item.tone : 'none']" :data-testid="`today-${item.key}`">
          <strong>{{ item.count }}</strong>
          <span>{{ t(`agencyWork.todayStrip.${item.key}`, item.count) }}</span>
          <i aria-hidden="true">→</i>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<script setup>
/**
 * What wants attention today, under the board's figures (AG-43): today's
 * events, overdue work, what is due within seven days, and the drafts. Every
 * count opens the list it was counted from, with the same filters.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { boardLinks } from '@/utils/agencyBoardLinks'

const props = defineProps({
  kpis: { type: Object, required: true },
  isOwner: { type: Boolean, default: false },
  lang: { type: String, required: true },
})

const { t } = useI18n()

const items = computed(() => {
  const to = boardLinks(props.lang, props.isOwner)
  return [
    { key: 'events', count: props.kpis.todayEvents ?? 0, to: to.today, tone: 'green' },
    { key: 'overdue', count: (props.isOwner ? props.kpis.overdueTasks : props.kpis.myOverdueTasks) ?? 0, to: to.overdue, tone: 'red' },
    { key: 'week', count: props.kpis.tasksThisWeek ?? 0, to: to.week, tone: 'amber' },
    { key: 'drafts', count: props.kpis.drafts ?? 0, to: to.drafts, tone: 'slate' },
  ]
})
</script>

<style scoped>
.today {
  margin-top: 16px;
  padding: 14px 18px;
}

.today h2 {
  margin: 0 0 10px;
  font-size: 18px;
}

.today ul {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.line {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  color: inherit;
  text-decoration: none;
}

.line:hover {
  border-color: var(--moss);
}

.line strong {
  font-size: 20px;
}

.line span {
  flex: 1;
  font-size: 13.5px;
}

.line i {
  color: var(--ink-3);
  font-style: normal;
}

.line.red strong {
  color: var(--rose-ink);
}

.line.amber strong {
  color: var(--gold-deep);
}

.line.none {
  color: var(--ink-3);
}

@media (max-width: 1180px) {
  .today ul {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .today ul {
    grid-template-columns: 1fr;
  }
}
</style>
