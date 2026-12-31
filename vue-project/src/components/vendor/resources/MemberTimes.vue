<template>
  <section class="card" data-testid="member-times">
    <h2>{{ t('memberTimes.title') }}</h2>
    <p class="muted">{{ t('memberTimes.hint') }}</p>
    <ul>
      <li v-for="one in times" :key="one.id">
        <span><b>{{ one.name }}</b> · {{ t(`memberTimes.kind.${one.kind}`) }}<small>{{ termText(one.startsAt, one.endsAt, locale) }}{{ one.note ? ` · ${one.note}` : '' }}</small></span>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => vendorTeamService.removeTime(one.id))">{{ t('common.remove') }}</button>
      </li>
    </ul>
    <form @submit.prevent="add">
      <label>{{ t('resources.one.PERSON') }}<select v-model="form.who" required data-testid="time-who"><option v-for="one in people" :key="one.id" :value="one.id">{{ one.name }}</option></select></label>
      <label>{{ t('memberTimes.what') }}<select v-model="form.kind"><option v-for="kind in ['LEAVE', 'SHIFT']" :key="kind" :value="kind">{{ t(`memberTimes.kind.${kind}`) }}</option></select></label>
      <label>{{ t('resources.space.from') }}<input v-model="form.from" type="datetime-local" required data-testid="time-from" /></label>
      <label>{{ t('resources.space.to') }}<input v-model="form.to" type="datetime-local" required :min="form.from" data-testid="time-to" /></label>
      <label>{{ t('memberTimes.note') }}<input v-model.trim="form.note" maxlength="200" :placeholder="t('memberTimes.noteHint')" /></label>
      <button type="submit" class="btn btn-primary btn-sm" :disabled="busy" data-testid="time-add">{{ t('memberTimes.add') }}</button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** Days off and duty of the vendor's people (VD-51). A day off stops new jobs in it; duty is only shown. */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { vendorTeamService } from '@/services/vendorTeam.service'
import { fromLocalInput } from '@/utils/localMoment'
import { termText } from '@/utils/termText'

const props = defineProps({ people: { type: Array, required: true } })

const { t, locale } = useI18n()
const times = ref([])
const busy = ref(false)
const error = ref('')
const form = reactive({ who: props.people[0]?.id ?? null, kind: 'LEAVE', from: '', to: '', note: '' })

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    times.value = await action()
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
onMounted(() => run(vendorTeamService.times))

async function add() {
  const time = { kind: form.kind, startsAt: fromLocalInput(form.from), endsAt: fromLocalInput(form.to), note: form.note || null }
  if (await run(() => vendorTeamService.addTime(form.who, time))) Object.assign(form, { from: '', to: '', note: '' })
}
</script>

<style scoped>
.card { margin-bottom: 14px; padding: 16px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
h2 { margin: 0 0 4px; font-size: 18px; }
ul { margin: 0 0 14px; padding: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 8px 0; border-top: 1px solid var(--line); }
li > span { min-width: 0; overflow-wrap: anywhere; }
small { display: block; color: var(--ink-3); font-size: 14px; }
form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; align-items: end; }
form label { display: grid; gap: 5px; min-width: 0; font-size: 13px; font-weight: 600; color: var(--ink-2); }
input, select { box-sizing: border-box; width: 100%; min-width: 0; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-weight: 400; }
.btn { min-height: 44px; }
.muted { margin: 0 0 8px; color: var(--ink-3); }
.error { color: var(--rose-ink); }
</style>
