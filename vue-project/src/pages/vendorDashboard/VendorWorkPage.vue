<template>
  <div>
    <PageHead :title="t('myWork.title')" :subtitle="t('myWork.subtitle')" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button v-if="error" type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>
    <p v-else-if="!mine" class="muted">{{ t('common.loading') }}</p>
    <p v-else-if="!mine.linked" class="card" data-testid="work-unlinked">{{ t(isOwner ? 'myWork.linkYourself' : 'myWork.askOwner') }}</p>
    <template v-else>
      <ul v-if="mine.times.length" class="card times" data-testid="my-times">
        <li v-for="one in mine.times" :key="one.id"><b>{{ t(`memberTimes.kind.${one.kind}`) }}</b> {{ termText(one.startsAt, one.endsAt, locale) }}{{ one.note ? ` · ${one.note}` : '' }}</li>
      </ul>
      <section v-if="todo.length" class="card todo" data-testid="my-todo">
        <h2>{{ t('myWork.todo') }}</h2>
        <ul><li v-for="one in todo" :key="one.id" :class="{ now: skopjeDay(one.dueAt) <= today }"><RouterLink :to="{ name: 'vendor.job', params: { lang: locale, bookingId: one.bookingId } }">{{ one.title }}</RouterLink><small :class="{ late: new Date(one.dueAt) < new Date() }">{{ momentText(one.dueAt, locale) }} · {{ one.job || t('deals.booking') }}</small></li></ul>
      </section>
      <p v-if="!mine.tasks.some(isToday) && !todo.some((one) => skopjeDay(one.dueAt) <= today)" class="card free" data-testid="work-free">{{ t(mine.tasks.length ? 'myWork.freeToday' : 'myWork.none') }}</p>
      <ol v-if="mine.tasks.length" class="days">
        <li v-for="task in mine.tasks" :key="task.bookingId" class="card" data-testid="my-task">
          <small :class="{ today: isToday(task) }">{{ isToday(task) ? `${t('myWork.today')} · ` : '' }}{{ termText(task.startsAt, task.endsAt, locale) }}</small>
          <h2><RouterLink :to="{ name: 'vendor.job', params: { lang: locale, bookingId: task.bookingId } }">{{ task.title || t('deals.booking') }}</RouterLink></h2>
          <p v-if="task.place">{{ task.place }}</p>
          <p class="muted">{{ [task.guests && t('resources.guestCount', { n: task.guests }), task.with.length && t('myWork.with', { names: task.with.join(', ') }), !task.firm && t('myWork.notFirm')].filter(Boolean).join(' · ') }}</p>
        </li>
      </ol>
    </template>
  </div>
</template>

<script setup>
/** The jobs the signed-in person is on, the nearest first; no amounts and nobody else's work (VD-50). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import { momentText } from '@/composables/useAdminNames'
import { hasRole } from '@/services/auth.service'
import { getErrorMessage } from '@/services/apiError'
import { vendorJobsService } from '@/services/vendorJobs.service'
import { vendorTeamService } from '@/services/vendorTeam.service'
import { skopjeDay, touchesDay } from '@/utils/skopjeDay'
import { termText } from '@/utils/termText'

const { t, locale } = useI18n()
const isOwner = hasRole('VENDOR')
const mine = ref(null)
const todo = ref([])
const error = ref('')

const today = skopjeDay()
/** By the clock of the country, not of the phone: a job past midnight is still tonight's and tomorrow's. */
const isToday = (task) => touchesDay(task.startsAt, task.endsAt, today)

async function load() {
  error.value = ''
  try {
    mine.value = await vendorTeamService.mine()
    if (mine.value?.linked) todo.value = await vendorJobsService.myTasks()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
onMounted(load)
</script>

<style scoped>
.card { padding: 14px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.times { margin: 0 0 12px; list-style: none; }
.days { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.days h2 { margin: 2px 0; font-size: 18px; overflow-wrap: anywhere; }
.days a { color: inherit; }
.days p { margin: 2px 0; }
.days small { font-size: 14px; color: var(--ink-2); }
.days small.today { font-weight: 700; color: var(--ivy-text, var(--ink)); }
.free { margin: 0 0 12px; }
.todo li.now a { text-decoration: underline; }
.todo { margin-bottom: 12px; }
.todo h2 { margin: 0 0 8px; font-size: 18px; }
.todo ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.todo a { color: inherit; font-weight: 600; }
.todo small { display: block; color: var(--ink-3); }
.todo small.late { color: var(--rose-ink); font-weight: 600; }
.muted { color: var(--ink-3); }
.error { color: var(--rose-ink); }
</style>
