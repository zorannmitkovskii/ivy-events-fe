<template>
  <section class="rules">
    <header class="rules-head">
      <div>
        <h3>{{ t('reminderRules.title') }}</h3>
        <p class="hint">{{ t('reminderRules.lead') }}</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-testid="rule-new" :disabled="!data" @click="start()">{{ t('reminderRules.add') }}</button>
    </header>

    <p v-if="error" class="err" role="alert">{{ error }} <button type="button" class="link" @click="load">{{ t('directory.retry') }}</button></p>
    <p v-else-if="!data" class="hint" role="status">{{ t('common.loading') }}</p>
    <p v-else-if="!data.rules.length" class="hint">{{ t('reminderRules.none') }}</p>

    <article v-for="rule in data?.rules ?? []" :key="rule.id" class="rule" :class="{ paused: rule.paused }" data-testid="rule">
      <div class="what">
        <h4>{{ rule.name }}<small v-if="rule.paused"> · {{ t('reminderRules.paused') }}</small></h4>
        <p>{{ whenOf(rule) }}, {{ hour(rule.sendAt) }} · {{ t(`reminderRules.to.${rule.recipient}`) }}</p>
        <p v-if="rule.status || rule.assigneeId" class="hint">{{ onlyOf(rule) }}</p>
        <div v-if="!rule.paused" class="next" data-testid="rule-next">
          <template v-if="rule.next">
            <b>{{ t('reminderRules.next', { when: moment(rule.next.at) }) }}</b>
            <ul>
              <li v-for="(task, i) in rule.next.tasks" :key="i">{{ task.title }} · {{ task.eventName }} → {{ task.to || t('reminderRules.nobody') }}</li>
              <li v-if="rule.next.count > rule.next.tasks.length">{{ t('reminderRules.more', { n: rule.next.count - rule.next.tasks.length }) }}</li>
            </ul>
          </template>
          <span v-else class="hint">{{ t('reminderRules.nothing') }}</span>
        </div>
      </div>
      <div class="acts">
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="act(() => api.pause(rule.id, !rule.paused))">{{ t(rule.paused ? 'reminderRules.resume' : 'reminderRules.pause') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="start(rule)">{{ t('common.edit') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="removing = rule">{{ t('common.delete') }}</button>
      </div>
    </article>

    <h3 class="past">{{ t('reminderRules.history') }}</h3>
    <div class="filter" role="group" :aria-label="t('reminderRules.history')">
      <button v-for="one in FILTERS" :key="one" type="button" :aria-pressed="filter === one" :class="{ on: filter === one }" @click="filter = one">{{ t(`reminderRules.state.${one}`) }}</button>
    </div>
    <p v-if="!shown.length" class="hint">{{ t('reminderRules.noHistory') }}</p>
    <ul v-else class="history">
      <li v-for="row in shown" :key="row.id" data-testid="delivery">
        <div>
          <b>{{ row.task }}</b> · {{ row.eventName }}
          <small>{{ moment(row.at) }} · {{ row.to || t('reminderRules.nobody') }} · {{ row.rule }}</small>
          <small v-if="row.reason">{{ t(`reminderRules.reason.${row.reason}`) }}</small>
        </div>
        <span class="state" :class="row.status">{{ t(`reminderRules.state.${row.status}`) }}</span>
        <button v-if="row.status === 'FAILED'" type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="delivery-retry" @click="retry(row)">{{ t('reminderRules.again') }}</button>
      </li>
    </ul>

    <BaseModal :open="editing" :title="t(form.id ? 'reminderRules.edit' : 'reminderRules.add')" @close="editing = false">
      <form id="rule-form" class="form" novalidate @submit.prevent="save">
        <label class="wide"><span>{{ t('reminderRules.name') }}</span><input v-model.trim="form.name" class="input" type="text" maxlength="80" data-testid="rule-name" /></label>
        <label><span>{{ t('reminderRules.when') }}</span>
          <select v-model="form.side" class="input" data-testid="rule-side"><option v-for="side in SIDES" :key="side" :value="side">{{ t(`reminderRules.side.${side}`) }}</option></select></label>
        <label v-if="form.side !== 'ON'"><span>{{ t('reminderRules.days') }}</span><input v-model.number="form.days" class="input" type="number" min="1" :max="form.side === 'BEFORE' ? 60 : 30" data-testid="rule-days" /></label>
        <label><span>{{ t('reminderRules.sendAt') }}</span><input v-model="form.sendAt" class="input" type="time" min="06:00" max="20:00" /></label>
        <label><span>{{ t('reminderRules.recipient') }}</span>
          <select v-model="form.recipient" class="input"><option v-for="to in ['ASSIGNEE', 'LEAD']" :key="to" :value="to">{{ t(`reminderRules.to.${to}`) }}</option></select></label>
        <label><span>{{ t('reminderRules.status') }}</span>
          <select v-model="form.status" class="input"><option value="">{{ t('reminderRules.anyStatus') }}</option><option v-for="status in ['PENDING', 'IN_PROGRESS']" :key="status" :value="status">{{ t(`reminderRules.only.${status}`) }}</option></select></label>
        <label><span>{{ t('reminderRules.assignee') }}</span>
          <select v-model="form.assigneeId" class="input"><option value="">{{ t('reminderRules.anyone') }}</option><option v-for="person in data?.team ?? []" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
        <p class="hint wide">{{ t('reminderRules.channelHint', { zone: data?.timezone }) }}</p>
        <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
      </form>
      <template #footer>
        <ButtonMain variant="outline" type="button" @click="editing = false">{{ t('common.cancel') }}</ButtonMain>
        <ButtonMain variant="main" type="submit" form="rule-form" :loading="busy">{{ t('common.save') }}</ButtonMain>
      </template>
    </BaseModal>
    <BaseModal :open="Boolean(removing)" :title="t('reminderRules.removeTitle')" @close="removing = null">
      <p>{{ t('reminderRules.removeText', { name: removing?.name }) }}</p>
      <template #footer>
        <ButtonMain variant="outline" type="button" @click="removing = null">{{ t('common.cancel') }}</ButtonMain>
        <ButtonMain variant="main" type="button" :loading="busy" @click="remove">{{ t('common.delete') }}</ButtonMain>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/** The agency's own task reminders: the rules, when each speaks next, and what became of the past ones (AG-65). */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { useToast } from '@/composables/useToast'
import { getErrorMessage } from '@/services/apiError'
import { taskRemindersService as api } from '@/services/taskReminders.service'
import { unwrapData } from '@/services/workspaceInbox.service'

const SIDES = ['BEFORE', 'ON', 'AFTER']
const FILTERS = ['ALL', 'SENT', 'SKIPPED', 'FAILED']
const { t, locale } = useI18n()
const toast = useToast()

const data = ref(null)
const rows = ref([])
const filter = ref('ALL')
const error = ref('')
const problem = ref('')
const busy = ref(false)
const editing = ref(false)
const removing = ref(null)
const form = reactive({ id: null, name: '', side: 'BEFORE', days: 3, sendAt: '09:00', recipient: 'ASSIGNEE', status: '', assigneeId: '' })

const shown = computed(() => rows.value.filter((row) => filter.value === 'ALL' || row.status === filter.value))
const hour = (time) => time?.slice(0, 5)

/** On the agency's clock, which is the one the rules run by. */
function moment(value) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: data.value?.timezone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value)).map((part) => [part.type, part.value]))
  const sep = locale.value === 'en' ? '/' : '.'
  return `${parts.day}${sep}${parts.month}${sep}${parts.year}, ${parts.hour}:${parts.minute}`
}

function whenOf({ daysFromDue: days }) {
  if (!days) return t('reminderRules.side.ON')
  return t(days < 0 ? 'reminderRules.before' : 'reminderRules.after', { n: Math.abs(days) })
}

function onlyOf(rule) {
  const person = data.value.team.find((one) => one.id === rule.assigneeId)
  return [rule.status && t(`reminderRules.only.${rule.status}`), rule.assigneeId && t('reminderRules.tasksOf', { name: person?.name ?? '—' })]
    .filter(Boolean).join(' · ')
}

async function load() {
  error.value = ''
  try {
    const [overview, history] = await Promise.all([api.overview(), api.history()])
    data.value = unwrapData(overview)
    rows.value = unwrapData(history) ?? []
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

function start(rule = null) {
  problem.value = ''
  const days = rule?.daysFromDue ?? -3
  Object.assign(form, {
    id: rule?.id ?? null, name: rule?.name ?? '', side: days < 0 ? 'BEFORE' : days ? 'AFTER' : 'ON', days: Math.abs(days) || 1,
    sendAt: hour(rule?.sendAt) ?? '09:00', recipient: rule?.recipient ?? 'ASSIGNEE', status: rule?.status ?? '', assigneeId: rule?.assigneeId ?? '',
  })
  editing.value = true
}

async function save() {
  if (busy.value) return
  const max = form.side === 'BEFORE' ? 60 : 30
  if (!form.name) problem.value = t('reminderRules.needName')
  else if (form.side !== 'ON' && !(Number.isInteger(form.days) && form.days >= 1 && form.days <= max)) problem.value = t('reminderRules.needDays', { max })
  else if (!form.sendAt || form.sendAt < '06:00' || form.sendAt > '20:00') problem.value = t('reminderRules.needHour')
  else {
    const days = form.side === 'ON' ? 0 : form.side === 'BEFORE' ? -form.days : form.days
    problem.value = await act(() => api.save(form.id, {
      name: form.name, daysFromDue: days, sendAt: form.sendAt, recipient: form.recipient,
      status: form.status || null, assigneeId: form.assigneeId || null,
    }), true)
    editing.value = Boolean(problem.value)
  }
}

async function remove() {
  await act(() => api.remove(removing.value.id))
  removing.value = null
}

/** @returns what went wrong, or nothing */
async function act(call, quiet = false) {
  busy.value = true
  try {
    data.value = unwrapData(await call())
    return ''
  } catch (e) {
    if (!quiet) toast.error(getErrorMessage(e))
    return getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function retry(row) {
  busy.value = true
  try {
    rows.value = unwrapData(await api.retry(row.id))
    const now = rows.value.find((one) => one.id === row.id)
    toast.success(t(now?.status === 'SKIPPED' ? 'reminderRules.stopped' : 'reminderRules.sentAgain'))
  } catch (e) {
    toast.error(getErrorMessage(e))
    await load()
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.rules-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
h3 { margin: 0 0 4px; font-size: 18px; }
.hint { color: var(--ink-3); font-size: 13px; }
.rule { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding: 16px 0; border-bottom: 1px solid var(--line); }
.what { flex: 1 1 300px; min-width: 0; overflow-wrap: anywhere; }
.what p { margin: 4px 0; font-size: 14px; }
.rule h4 { margin: 0; font-size: 16px; }
.rule h4 small { color: var(--ink-3); font-weight: 400; }
.next { margin-top: 8px; font-size: 14px; }
.next ul { margin: 4px 0 0; padding-left: 18px; color: var(--ink-2, var(--ink-3)); }
.acts { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; }
.past { margin-top: 28px; }
.filter { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.filter button { min-height: 40px; padding: 6px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.filter .on { background: var(--ivy); color: var(--on-ivy); }
.history { margin: 0; padding: 0; list-style: none; }
.history li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 12px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.history li > div { flex: 1 1 220px; min-width: 0; overflow-wrap: anywhere; }
.history small { display: block; color: var(--ink-3); font-size: 13px; }
.state { font-weight: 600; }
.state.SENT { color: var(--moss); }
.state.FAILED { color: var(--rose-ink); }
.link { border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
</style>
