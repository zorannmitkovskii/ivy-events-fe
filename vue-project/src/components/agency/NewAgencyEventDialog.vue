<template>
  <BaseModal :open="open" :title="client ? t('newAgencyEvent.won.title', { name: client.name }) : regular ? t('clientCard.newEventFor', { name: regular.name }) : t('newAgencyEvent.title')" @close="$emit('close')">
    <form id="new-agency-event" class="nae" novalidate @submit.prevent="create">
      <fieldset :disabled="busy">
        <legend>{{ t('newAgencyEvent.what') }}</legend>
        <label v-for="option in kinds" :key="option" class="nae__kind">
          <input v-model="form.kind" type="radio" name="nae-kind" :value="option" />
          <span><b>{{ t(`newAgencyEvent.kind.${option}.title`) }}</b><small>{{ t(`newAgencyEvent.kind.${option}.body`) }}</small></span>
        </label>
      </fieldset>
      <p v-if="paused" class="nae__note" data-testid="nae-paused">{{ t('errors.codes.BR_AGENCY_PLANNING_PAUSED') }}</p>

      <template v-if="form.kind === 'EXISTING'">
        <label v-if="existing.length">
          <span>{{ t('newAgencyEvent.won.event') }}</span>
          <select id="nae-event" v-model="form.eventId" :disabled="busy" :aria-invalid="tried && !form.eventId">
            <option value="" disabled>{{ t('newAgencyEvent.pick') }}</option>
            <option v-for="event in existing" :key="event.id" :value="event.id">{{ existingLabel(event) }}</option>
          </select>
          <small v-if="tried && !form.eventId" class="nae__error">{{ t('newAgencyEvent.won.needEvent') }}</small>
        </label>
        <p v-else-if="existingLoaded" data-testid="nae-none">{{ t('newAgencyEvent.won.none') }}</p>
        <p class="nae__note">{{ t('newAgencyEvent.won.owner') }}</p>
        <p v-if="isOwner" class="nae__note">
          <button type="button" class="nae__link" data-testid="nae-invite" @click="$emit('invite', client)">{{ t('newAgencyEvent.won.invite') }}</button>
        </p>
      </template>

      <template v-else>
      <label>
        <span>{{ t('newAgencyEvent.name') }}</span>
        <input id="nae-name" v-model.trim="form.name" type="text" maxlength="255" :disabled="busy" :aria-invalid="tried && !form.name" />
        <small v-if="tried && !form.name" class="nae__error">{{ t('newAgencyEvent.need.name') }}</small>
      </label>

      <label>
        <span>{{ t('newAgencyEvent.type') }}</span>
        <select id="nae-type" v-model="form.type" :disabled="busy" :aria-invalid="tried && !form.type">
          <option value="" disabled>{{ t('newAgencyEvent.pick') }}</option>
          <option v-for="type in types" :key="type.key" :value="type.key">{{ type.label }}</option>
        </select>
        <small v-if="tried && !form.type" class="nae__error">{{ t('newAgencyEvent.need.type') }}</small>
      </label>

      <label>
        <span>{{ t('newAgencyEvent.date') }}</span>
        <input id="nae-date" v-model="form.date" type="date" :min="today" :disabled="busy" :aria-invalid="tried && !dateOk" />
        <small v-if="tried && !dateOk" class="nae__error">{{ t('newAgencyEvent.need.date') }}</small>
      </label>

      <label v-if="isOwner && team.length > 1">
        <span>{{ t('newAgencyEvent.lead') }}</span>
        <select id="nae-lead" v-model="form.organizerId" :disabled="busy">
          <option v-for="person in team" :key="person.id" :value="person.id">{{ person.name }}</option>
        </select>
      </label>

      <p class="nae__note">{{ t('newAgencyEvent.later') }}</p>
      <p v-if="isOwner && !client && !regular" class="nae__note">
        <RouterLink :to="`/${lang}/agency/pipeline`" @click="$emit('close')">{{ t('newAgencyEvent.connect') }}</RouterLink>
      </p>
      </template>
      <p v-if="error" class="nae__error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <button type="button" class="nae__do" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" form="new-agency-event" class="nae__do nae__do--main" :disabled="busy || (form.kind === 'EXISTING' && !existing.length)" data-testid="nae-create">
        {{ t(`newAgencyEvent.create.${form.kind}`) }}
      </button>
    </template>
  </BaseModal>
</template>

<script setup>
/**
 * A new event of the agency, the same short form wherever it is asked for
 * (AG-07). Only the event by default: no design, no names, no price. With an
 * invitation, the same event goes on to choosing a design for it.
 *
 * <p>Zone, currency and language are not asked for: the server takes them from
 * the agency's settings, and the event keeps them (AG-46).
 *
 * <p>Opened for a client who said yes (AG-40), it wins that client into the
 * event: a new one, filled in from what the client asked for, or one that is
 * already there. Closing it leaves the client as they were.
 *
 * <p>A dialog, so closing it leaves the page and its filters as they were.
 */
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import { PLANNED_CATEGORIES } from '@/utils/eventTypes'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { useEventCategories } from '@/composables/usePublicCatalog'
import { useOpenAgencyEvent } from '@/composables/useOpenAgencyEvent'
import { leadOrganizerService } from '@/services/leadOrganizer.service'
import { crmService } from '@/services/crm.service'
import { flowService } from '@/services/flow.service'
import { eventsService } from '@/services/events.service'
import { formatDay } from '@/utils/agencyFormat.js'
import { getUserId, getUsername } from '@/services/auth.service'
import { getErrorMessage } from '@/services/apiError'
import { selectEvent } from '@/services/eventSelection.service'
import { setInvitationName } from '@/store/onboarding.store'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** The client being won; without one the form only makes an event. */
  client: { type: Object, default: null },
  /** A client the agency already has, asking for another event (AG-68). */
  regular: { type: Object, default: null },
})
const emit = defineEmits(['close', 'won', 'invite'])

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { isOwner, mayCreateEvents } = useAgencyRole()
const { openEvent } = useOpenAgencyEvent()
const { categories, load: loadCategories } = useEventCategories()
const lang = computed(() => route.params.lang || 'mk')

const empty = () => ({ kind: 'PLAN', name: '', type: '', date: '', organizerId: '', eventId: '' })
const form = reactive(empty())
const team = ref([])
const busy = ref(false)
const existing = ref([])
const existingLoaded = ref(false)
const tried = ref(false)
const error = ref('')
/** One per opening: sent again after a failure, the server answers with the event the first one made. */
let requestId = ''

const localDay = (now) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
const today = ref(localDay(new Date()))
const dateOk = computed(() => !!form.date && form.date >= today.value)

/** Any kind of event can be planned; an invitation only where there are designs for it. */
const types = computed(() => PLANNED_CATEGORIES
  .map((category) => ({ category, card: categories.value.find((card) => card.category === category) }))
  .filter(({ card }) => form.kind === 'PLAN' || card?.available)
  .flatMap(({ category, card }) => {
    const label = t(categoryLabelKey(category) || `eventTypes.${category}`)
    return card?.types?.length > 1
      ? card.types.map((code) => ({ key: `${category}/${code}`, category, code, label: `${label} · ${t(`onboarding.category.types.${code}`, code)}` }))
      : [{ key: category, category, code: null, label }]
  }))

/** Planning without an invitation was stopped for this agency (AG-129): only an invitation can be started. */
const paused = ref(false)
async function askPlanning() {
  const answer = await flowService.own().catch(() => null)
  paused.value = (answer?.data?.data ?? answer?.data)?.on === false
  if (paused.value && form.kind === 'PLAN') form.kind = 'INVITE'
}

const kinds = computed(() => [
  ...(!props.client || mayCreateEvents.value ? [...(paused.value ? [] : ['PLAN']), 'INVITE'] : []),
  ...(props.client ? ['EXISTING'] : []),
])

const existingLabel = (event) => [event.name, event.date && formatDay(event.date, locale.value), event.couples && t('newAgencyEvent.won.couples')]
  .filter(Boolean).join(' · ')

/** What the client asked for, as this form's own kind of event. */
function typeOf(code) {
  const own = types.value.find((type) => type.code === code || type.key === code)
  return own?.key ?? categories.value.find((card) => card.types?.includes(code))?.category ?? ''
}

async function fillFromClient(client) {
  Object.assign(form, { name: client.name || '', date: client.expectedDate || '' })
  if (!mayCreateEvents.value) form.kind = 'EXISTING'
  existing.value = []
  existingLoaded.value = false
  crmService.connectableEvents()
    .then((answer) => { if (props.client === client) existing.value = answer?.data ?? answer ?? [] })
    .catch((failure) => { error.value = getErrorMessage(failure) })
    .finally(() => { existingLoaded.value = true })
  await loadCategories()
  await nextTick()
  if (client.eventType && !form.type) form.type = typeOf(client.eventType)
}

watch(types, (list) => {
  if (form.type && !list.some((type) => type.key === form.type)) form.type = ''
})

watch(() => props.open, async (open) => {
  if (!open) return
  Object.assign(form, empty(), { organizerId: getUserId() || '' })
  requestId = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  today.value = localDay(new Date())
  tried.value = false
  error.value = ''
  loadCategories()
  askPlanning()
  if (props.client) fillFromClient(props.client)
  // Without the list the person making it leads it, as before.
  if (isOwner.value) team.value = await leadOrganizerService.team().catch(() => [])
  // Who answered for the client goes on leading the event, unless it is changed here.
  if (props.client && team.value.some((person) => person.id === props.client.ownerId)) form.organizerId = props.client.ownerId
}, { immediate: true })

async function connect() {
  if (!form.eventId) {
    document.getElementById('nae-event')?.focus()
    return
  }
  busy.value = true
  error.value = ''
  try {
    const answer = await crmService.win(props.client.id, { eventId: form.eventId })
    emit('won', answer?.data ?? answer)
    emit('close')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

/** The event, by itself or as what a client has become. */
async function make(details) {
  if (!props.client && !props.regular) return eventsService.create(details)
  const answer = await (props.client ? crmService.win(props.client.id, { event: details }) : crmService.newClientEvent(props.regular.id, details))
  const won = answer?.data ?? answer
  emit('won', won)
  return { id: won.convertedEventId }
}

async function create() {
  if (busy.value) return
  tried.value = true
  if (form.kind === 'EXISTING') {
    await connect()
    return
  }
  const type = types.value.find((one) => one.key === form.type)
  if (!form.name || !type || !dateOk.value) {
    const first = !form.name ? 'nae-name' : !type ? 'nae-type' : 'nae-date'
    document.getElementById(first)?.focus()
    return
  }
  busy.value = true
  error.value = ''
  try {
    const event = await make({
      name: form.name,
      categoryType: type.category,
      ...(type.code ? { typeCode: type.code } : {}),
      date: form.date,
      status: 'DRAFT',
      username: getUsername(),
      withInvitation: form.kind === 'INVITE',
      clientRequestId: requestId,
      ...(form.organizerId && form.organizerId !== getUserId() ? { organizerId: form.organizerId } : {}),
    })
    emit('close')
    if (form.kind === 'INVITE') {
      selectEvent({ id: event.id, categoryType: type.category, status: 'DRAFT' })
      setInvitationName('')
      await router.push({ name: 'dashboard.invitations', params: { lang: lang.value }, query: { then: 'edit' } })
    } else {
      openEvent({ eventId: event.id, categoryType: type.category, status: 'DRAFT' }, 'guests')
    }
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.nae { display: grid; gap: 14px; }
.nae fieldset { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
.nae legend, .nae label > span { padding: 0; margin-bottom: 6px; font-weight: 600; font-size: 14px; }
.nae label { display: grid; }
.nae .nae__kind { grid-template-columns: auto 1fr; gap: 10px; align-items: start; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; cursor: pointer; }
.nae__kind:has(input:checked) { border-color: var(--brand); background: var(--mist-2, #f2f6f3); }
.nae .nae__kind > span { display: grid; margin: 0; font-weight: 400; }
.nae__kind small, .nae__note { opacity: 0.8; font-size: 14px; }
.nae input:not([type='radio']), .nae select { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.nae [aria-invalid='true'] { border-color: #a4312a; }
.nae p { margin: 0; }
.nae a, .nae__link { display: inline-flex; min-height: 44px; align-items: center; text-decoration: underline; }
.nae__link { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.nae__do { min-height: 44px; padding: 0 20px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.nae__do--main { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
.nae__do:disabled { opacity: 0.6; cursor: default; }
.nae__error { color: #a4312a; font-size: 14px; }
</style>
