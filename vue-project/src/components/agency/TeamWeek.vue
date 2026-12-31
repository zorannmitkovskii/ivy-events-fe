<template>
  <section class="card" data-testid="team-week">
    <div class="card-head">
      <h2>{{ t('teamWeek.title') }}</h2>
      <button type="button" class="btn btn-ghost btn-sm" data-testid="absence-open" :disabled="!week" @click="startAbsence">{{ t('teamWeek.addAbsence') }}</button>
    </div>
    <p v-if="error" class="wrong" role="alert">{{ error }} <button type="button" class="link" @click="load">{{ t('directory.retry') }}</button></p>
    <p v-else-if="!week" class="quiet" role="status">{{ t('common.loading') }}</p>
    <p v-else-if="!week.people.length" class="quiet">{{ t('teamWeek.nobody') }}</p>

    <article v-for="person in week?.people ?? []" :key="person.id" class="person" :data-person="person.id">
      <header>
        <h3>{{ nameOf(person) }}<small v-if="person.me"> · {{ t('teamWeek.me') }}</small></h3>
        <p>{{ t('teamWeek.tasks', { n: person.tasks }) }}<span v-if="person.late" class="late"> · {{ t('teamWeek.late', { n: person.late }) }}</span></p>
      </header>
      <ul v-if="person.absences.length || person.terms.length">
        <li v-for="away in person.absences" :key="away.id" class="away">
          <span><b>{{ t('teamWeek.away') }}</b> {{ days(away) }}<template v-if="away.note"> · {{ away.note }}</template></span>
          <button v-if="week.mayMove || person.me" type="button" class="link" @click="endAbsence(away)">{{ t('common.delete') }}</button>
        </li>
        <li v-for="term in person.terms" :key="term.id" :class="{ clash: term.clash }" data-testid="team-term">
          <span><b>{{ hours(term) }}</b> {{ term.eventId ? titleOf(term) : t('teamWeek.taken') }}</span>
          <template v-if="term.clash">
            <span class="clash-note">{{ t('teamWeek.clash', { when: hours(term.clash) }) }}</span>
            <template v-if="week.mayMove && term.eventId">
              <label v-if="term.free.length" class="give">
                <span>{{ t('teamWeek.giveTo') }}</span>
                <select :disabled="Boolean(moving)" data-testid="give-to" @change="give(term, $event.target)">
                  <option value="">{{ t('teamWeek.choose') }}</option>
                  <option v-for="id in term.free" :key="id" :value="id">{{ nameOf(byId.get(id)) }}</option>
                </select>
              </label>
              <span v-else class="quiet">{{ t(`teamWeek.nobodyFree.${term.kind}`) }}</span>
            </template>
          </template>
        </li>
      </ul>
      <p v-else class="quiet">{{ t('teamWeek.free') }}</p>
    </article>

    <BaseModal :open="adding" :title="t('teamWeek.addAbsence')" @close="adding = false">
      <form id="absence-form" class="form" novalidate @submit.prevent="saveAbsence">
        <label v-if="week?.mayMove" class="wide"><span>{{ t('teamWeek.who') }}</span>
          <select v-model="absence.userId" class="input" data-testid="absence-who"><option v-for="person in week.people" :key="person.id" :value="person.id">{{ nameOf(person) }}</option></select>
        </label>
        <label><span>{{ t('teamWeek.from') }}</span><DateInput v-model="absence.from" input-id="absence-from" input-class="input" /></label>
        <label><span>{{ t('teamWeek.until') }}</span><DateInput v-model="absence.until" input-id="absence-until" input-class="input" /></label>
        <label class="wide"><span>{{ t('teamWeek.note') }}</span><input v-model.trim="absence.note" class="input" type="text" maxlength="200" /><small>{{ t('teamWeek.noteHint') }}</small></label>
        <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
      </form>
      <template #footer>
        <ButtonMain variant="outline" type="button" @click="adding = false">{{ t('common.cancel') }}</ButtonMain>
        <ButtonMain variant="main" type="submit" form="absence-form" :loading="saving">{{ t('common.save') }}</ButtonMain>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/**
 * Seven days of the agency's team: who is taken when, twice, or away, and who
 * could step in (AG-54). An event the reader does not work on is only "taken".
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { useToast } from '@/composables/useToast'
import { confirmDialog } from '@/composables/useConfirm'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { eventCalendarService } from '@/services/planning.service'
import { leadOrganizerService } from '@/services/leadOrganizer.service'
import { getErrorMessage } from '@/services/apiError'
import { dayOf } from '@/utils/monthGrid'

const props = defineProps({ from: { type: String, required: true } })
const emit = defineEmits(['changed'])
const { t, locale } = useI18n()
const toast = useToast()

const week = ref(null)
const error = ref('')
const moving = ref('')
const byId = computed(() => new Map((week.value?.people ?? []).map((person) => [person.id, person])))
const nameOf = (person) => person?.name || t('agencyWork.team.unknown')

let asked = 0
async function load() {
  const turn = ++asked
  error.value = ''
  try {
    const answer = await agencyWorkspaceService.teamWeek(props.from)
    if (turn === asked) week.value = answer
  } catch (failure) {
    if (turn === asked) error.value = getErrorMessage(failure)
  }
}
watch(() => props.from, load, { immediate: true })

const day = (key) => dayOf(key.slice(0, 10)).toLocaleDateString(locale.value, { weekday: 'short', day: 'numeric', month: 'numeric' })
const days = (away) => (away.from === away.until ? day(away.from) : `${day(away.from)} – ${day(away.until)}`)
const titleOf = (term) => (term.kind === 'EVENT' ? term.event : [term.title, term.event].filter(Boolean).join(' · '))
/** From one midnight to another is whole days. */
function hours({ from, until }) {
  const [start, end] = [from.slice(11, 16), until.slice(11, 16)]
  if (start === '00:00' && end === '00:00') return `${day(from)}, ${t('scheduleOverlap.wholeDay')}`
  return `${day(from)} ${start}–${end}`
}

/** An event goes to a new lead, a meeting to a new organizer; then both people's days are read again. */
async function give(term, select) {
  const to = select.value
  if (!to) return
  moving.value = term.id
  try {
    if (term.kind === 'EVENT') await leadOrganizerService.assign(term.eventId, to)
    else await eventCalendarService.reassign(term.eventId, term.id, to)
    await load()
    emit('changed')
  } catch (failure) {
    select.value = ''
    toast.apiError(failure)
  } finally {
    moving.value = ''
  }
}

const adding = ref(false)
const saving = ref(false)
const problem = ref('')
const absence = reactive({ userId: '', from: '', until: '', note: '' })
function startAbsence() {
  Object.assign(absence, { userId: (week.value.people.find((person) => person.me) ?? week.value.people[0])?.id ?? '', from: props.from, until: props.from, note: '' })
  problem.value = ''
  adding.value = true
}

async function saveAbsence() {
  problem.value = !absence.userId || !absence.from || !absence.until || absence.until < absence.from ? t('teamWeek.period') : ''
  if (problem.value) return
  saving.value = true
  try {
    await agencyWorkspaceService.addAbsence({ ...absence })
    adding.value = false
    await load()
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}

async function endAbsence(away) {
  if (!(await confirmDialog(t('teamWeek.confirmEnd', { when: days(away) }), { danger: true }))) return
  try {
    await agencyWorkspaceService.removeAbsence(away.id)
    await load()
  } catch (failure) {
    toast.apiError(failure)
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.person { padding: 14px 0; border-top: 1px solid var(--line); }
.person header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 14px; }
.person h3 { margin: 0; font-size: 16px; }
.person header p, .quiet { margin: 0; color: var(--ink-3); font-size: 14px; }
.person ul { display: grid; gap: 6px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 14px; }
.person li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 8px 10px; border-radius: 8px; background: var(--mist-2); overflow-wrap: anywhere; }
.person .away { background: var(--gold-soft); color: var(--gold-deep); }
.person .clash { background: var(--rose); color: var(--rose-ink); }
.clash-note, .late { font-weight: 600; }
.late { color: var(--rose-ink); }
.clash .quiet { color: inherit; }
.give { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.give span { white-space: nowrap; }
.give select { min-height: 44px; max-width: 100%; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font-size: 14px; }
.link { min-height: 44px; padding: 0 6px; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
.wrong { color: var(--error); }
</style>
