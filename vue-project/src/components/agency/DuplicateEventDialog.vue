<template>
  <BaseModal :open="!!source" :title="t('duplicateEvent.title', { name: source?.name })" @close="$emit('close')">
    <form id="duplicate-event" class="form" novalidate @submit.prevent="create">
      <p class="wide">{{ t('duplicateEvent.never') }}</p>
      <label class="wide"><span>{{ t('newAgencyEvent.name') }}</span><input id="dup-name" v-model.trim="form.name" class="input" type="text" maxlength="255" :aria-invalid="tried && !form.name" /></label>
      <label><span>{{ t('duplicateEvent.date') }}</span><DateInput v-model="form.date" input-id="dup-date" input-class="input" :invalid="tried && !dateOk" /></label>
      <label v-if="clients.length"><span>{{ t('duplicateEvent.client') }}</span>
        <select id="dup-client" v-model="form.clientId" class="input"><option value="">{{ t('duplicateEvent.noClient') }}</option><option v-for="one in clients" :key="one.id" :value="one.id">{{ one.name }}</option></select>
      </label>
      <label v-if="isOwner && team.length > 1"><span>{{ t('newAgencyEvent.lead') }}</span>
        <select id="dup-lead" v-model="form.organizerId" class="input"><option v-for="person in team" :key="person.id" :value="person.id">{{ person.name }}</option></select>
      </label>

      <fieldset v-if="structure" class="wide parts">
        <legend>{{ t('duplicateEvent.what') }}</legend>
        <div v-for="part in offered" :key="part.key" class="part">
          <label><input v-model="form.parts" type="checkbox" :value="part.key" /><span>{{ t(`duplicateEvent.part.${part.key}`) }}<small>{{ part.note }}</small></span></label>
          <div v-if="part.key === 'BUDGET' && form.parts.includes('BUDGET')" class="categories">
            <label v-for="line in structure.budget" :key="line.category"><input v-model="form.categories" type="checkbox" :value="line.category" /><span>{{ t(`budget.categoryNames.${line.category}`) }}<small>{{ formatMoney(line.planned, structure.currency, locale) }}</small></span></label>
          </div>
        </div>
        <p v-if="!offered.length">{{ t('duplicateEvent.empty') }}</p>
      </fieldset>

      <section v-if="dates.length" class="wide" data-testid="dup-dates">
        <h3>{{ t('duplicateEvent.dates') }}</h3>
        <p v-if="past" class="past">{{ t('duplicateEvent.past', { n: past }) }}</p>
        <ul><li v-for="(task, index) in dates" :key="index"><span>{{ task.title }}</span><b :class="{ past: isPast(task) }">{{ task.date ? dayText(task.date, locale) : t('duplicateEvent.noDate') }}</b></li></ul>
      </section>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="duplicate-event" :loading="busy" :disabled="!ready" data-testid="dup-create">{{ t('duplicateEvent.create') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/**
 * A new draft with the plan of another event and none of its people (AG-50).
 * The dates it would have are shown before it is made, for the very date
 * chosen: until they arrive there is nothing to confirm.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { dayText } from '@/composables/useAdminNames'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { useOpenAgencyEvent } from '@/composables/useOpenAgencyEvent'
import { getErrorMessage } from '@/services/apiError'
import { getUserId } from '@/services/auth.service'
import { crmService } from '@/services/crm.service'
import { eventsService } from '@/services/events.service'
import { leadOrganizerService } from '@/services/leadOrganizer.service'
import { formatMoney } from '@/utils/agencyFormat'

/** @prop source a row of the agency's list: `eventId`, `name` */
const props = defineProps({ source: { type: Object, default: null } })
const emit = defineEmits(['close'])
const { t, locale } = useI18n()
const { isOwner } = useAgencyRole()
const { openEvent } = useOpenAgencyEvent()

const form = reactive({ name: '', date: '', clientId: '', organizerId: '', parts: [], categories: [] })
const structure = ref(null)
/** The date the shown structure was asked for. */
const shownFor = ref(null)
const clients = ref([])
const team = ref([])
const busy = ref(false)
const tried = ref(false)
const problem = ref('')
let requestId = ''

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Skopje' })
const dateOk = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(form.date) && form.date >= today())
const ready = computed(() => !!structure.value && (!dateOk.value || shownFor.value === form.date))
const offered = computed(() => {
  const { budget, tasks, tables, seats, program } = structure.value
  return [
    budget?.length && { key: 'BUDGET', note: t('duplicateEvent.categories', { n: budget.length }) },
    tasks.length && { key: 'TASKS', note: t('duplicateEvent.tasks', { n: tasks.length }) },
    tables && { key: 'SEATING', note: t('duplicateEvent.tables', { n: tables, seats }) },
    program.length && { key: 'PROGRAM', note: t('duplicateEvent.program', { n: program.length }) },
  ].filter(Boolean)
})
const dates = computed(() => (structure.value && dateOk.value && shownFor.value === form.date && form.parts.includes('TASKS') ? structure.value.tasks : []))
const isPast = (task) => !!task.date && task.date < today()
const past = computed(() => dates.value.filter(isPast).length)

watch(() => props.source, async (source) => {
  if (!source) return
  Object.assign(form, { name: '', date: '', clientId: '', organizerId: getUserId() || '', parts: [], categories: [] })
  // One id per opening: pressed again, it is the same draft.
  requestId = crypto.randomUUID()
  structure.value = null
  tried.value = false
  problem.value = ''
  await load()
  if (props.source !== source || !structure.value) return
  form.parts = offered.value.map((part) => part.key)
  form.categories = (structure.value.budget || []).map((line) => line.category)
  crmService.clients().then((answer) => { clients.value = answer?.data ?? answer ?? [] }).catch(() => { clients.value = [] })
  if (isOwner.value) team.value = await leadOrganizerService.team().catch(() => [])
}, { immediate: true })

watch(() => form.date, () => { if (props.source && dateOk.value) load() })

async function load() {
  const { source } = props
  const date = form.date
  try {
    const answer = await eventsService.structure(source.eventId, date)
    if (props.source !== source || form.date !== date) return
    structure.value = answer?.data ?? answer
    shownFor.value = date
    problem.value = ''
  } catch (failure) {
    if (props.source === source) problem.value = getErrorMessage(failure)
  }
}

async function create() {
  if (busy.value || !ready.value) return
  tried.value = true
  problem.value = !form.name ? t('newAgencyEvent.need.name') : !dateOk.value ? t('newAgencyEvent.need.date') : ''
  if (problem.value) return
  busy.value = true
  const { categoryType, typeCode } = structure.value
  const parts = form.parts.filter((part) => part !== 'BUDGET' || form.categories.length)
  const event = {
    name: form.name, categoryType, ...(typeCode ? { typeCode } : {}), date: form.date, status: 'DRAFT', withInvitation: false, clientRequestId: requestId,
    copyOf: { eventId: props.source.eventId, parts, categories: form.categories },
    ...(form.organizerId && form.organizerId !== getUserId() ? { organizerId: form.organizerId } : {}),
  }
  try {
    const answer = await (form.clientId ? crmService.newClientEvent(form.clientId, event) : eventsService.create(event))
    const made = answer?.data ?? answer
    emit('close')
    openEvent({ eventId: made.convertedEventId ?? made.id, categoryType, status: 'DRAFT' })
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.parts { display: grid; gap: 4px; margin: 0; padding: 10px 14px; border: 1px solid var(--line, #ddd); border-radius: 10px; }
.parts legend { padding: 0 6px; font-size: 14px; font-weight: 600; }
.form .parts label { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.parts input { width: 20px; height: 20px; flex: none; }
.parts small { display: block; font-size: 14px; opacity: 0.85; }
.categories { padding-left: 30px; }
.categories label { font-weight: 400; }
section h3 { margin: 0 0 6px; font-size: 16px; }
section ul { max-height: 260px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
section li { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-top: 1px solid var(--line, #eee); font-size: 14px; }
section li span { min-width: 0; overflow-wrap: anywhere; }
section li b { flex: none; }
.past { color: var(--rose-ink, #a4312a); font-size: 14px; }
</style>
