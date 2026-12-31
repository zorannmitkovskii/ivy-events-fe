<template>
  <BaseModal :open="!!clientId || creating" :title="other ? t('clientCard.mergeTitle') : card?.name || t('clientCard.new')" @close="$emit('close')">
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <!-- What joining does, before it is done. -->
    <div v-if="other" class="cc" data-testid="merge-preview">
      <p>{{ t('clientCard.mergeWhy') }}</p>
      <fieldset :disabled="busy">
        <legend>{{ t('clientCard.keep') }}</legend>
        <label v-for="side in [card, other]" :key="side.id" class="side">
          <input v-model="keepId" type="radio" name="keep-client" :value="side.id" />
          <span>
            <b>{{ side.name }}</b>
            <small v-for="person in side.contacts" :key="person.id">{{ lineOf(person) }}</small>
            <small v-for="one in side.requests" :key="one.request.id">{{ t(`crm.stage${one.request.stage}`) }}: {{ one.request.name }} · {{ dayText(one.at, locale) }}</small>
            <small v-for="event in side.events" :key="event.id">{{ t('clientCard.event') }}: {{ eventLine(event) }}</small>
          </span>
        </label>
      </fieldset>
      <p>{{ t('clientCard.mergeWhat', { from: leaving?.name, to: kept?.name }) }}</p>
    </div>

    <div v-else-if="card || creating" class="cc">
      <section v-if="mayEdit && card" class="do">
        <button type="button" class="act" data-testid="client-request" @click="$emit('request', card)">{{ t('agencyScreens.clients.newInquiry') }}</button>
        <button v-if="mayCreateEvents" type="button" class="act" data-testid="client-event" @click="$emit('event', card)">{{ t('clientCard.newEvent') }}</button>
        <button v-if="!editing" type="button" class="act" data-testid="client-edit" @click="edit">{{ t('crm.form.change') }}</button>
      </section>

      <form v-if="editing || creating" class="edit" novalidate @submit.prevent="save">
        <label><span>{{ t('clientCard.kind') }}</span>
          <select v-model="form.kind" :disabled="busy"><option v-for="kind in ['PERSON', 'COMPANY']" :key="kind" :value="kind">{{ t(`clientCard.kinds.${kind}`) }}</option></select>
        </label>
        <label><span>{{ t('crm.name') }}</span><input v-model.trim="form.name" type="text" maxlength="160" :disabled="busy" data-testid="client-name" /></label>
        <label><span>{{ t('crm.form.notes') }}</span><textarea v-model.trim="form.notes" rows="2" maxlength="4000" :disabled="busy"></textarea></label>
        <p class="do">
          <button type="submit" class="act act--main" :disabled="busy || !form.name" data-testid="client-save">{{ t('crm.form.save') }}</button>
          <button v-if="card" type="button" class="act" :disabled="busy" @click="editing = false">{{ t('common.cancel') }}</button>
        </p>
      </form>
      <p v-else class="facts"><span class="kind">{{ t(`clientCard.kinds.${card.kind}`) }}</span><span v-if="card.notes" class="notes">{{ card.notes }}</span></p>

      <template v-if="card">
        <section v-if="card.matches.length" class="matches" data-testid="client-matches">
          <h4>{{ t('clientCard.maybeDouble') }}</h4>
          <p v-for="match in card.matches" :key="match.id">
            <span><b>{{ match.name }}</b> · {{ match.by.map((by) => t(`clientCard.same.${by}`)).join(', ') }} · {{ t('clientCard.requestsCount', { n: match.requests }, match.requests) }}</span>
            <button v-if="mayEdit" type="button" class="act" :disabled="busy" @click="preview(match.id)">{{ t('clientCard.compare') }}</button>
          </p>
        </section>

        <section>
          <h4>{{ t('clientCard.people') }}</h4>
          <ul>
            <li v-for="person in card.contacts" :key="person.id">
              <form v-if="contact?.id === person.id" class="edit" novalidate @submit.prevent="saveContact"><ContactFields v-model="contact" :busy="busy" @cancel="contact = null" /></form>
              <template v-else>
                <span class="what">
                  <b>{{ person.name }}</b><small v-if="person.role">{{ person.role }}</small>
                  <small class="reach">
                    <a v-if="person.phone" :href="`tel:${person.phone.replace(/[^+\d]/g, '')}`">{{ person.phone }}</a>
                    <a v-if="person.email" :href="`mailto:${person.email}`">{{ person.email }}</a>
                  </small>
                </span>
                <span v-if="mayEdit" class="do">
                  <button type="button" class="act" :aria-label="`${t('crm.form.change')}: ${person.name}`" @click="contact = { ...person }">{{ t('crm.form.change') }}</button>
                  <button type="button" class="act" :disabled="busy" :aria-label="`${t('common.delete')}: ${person.name}`" @click="remove(person)">{{ t('common.delete') }}</button>
                </span>
              </template>
            </li>
          </ul>
          <form v-if="contact && !contact.id" class="edit" novalidate @submit.prevent="saveContact"><ContactFields v-model="contact" :busy="busy" @cancel="contact = null" /></form>
          <button v-else-if="mayEdit" type="button" class="act" data-testid="client-add-person" @click="contact = { name: '', role: '', phone: '', email: '' }">+ {{ t('clientCard.addPerson') }}</button>
        </section>

        <section data-testid="client-events">
          <h4>{{ t('clientCard.events') }}</h4>
          <template v-for="year in years" :key="year.key">
            <h5>{{ year.key || t('clientCard.noDate') }}</h5>
            <ul>
              <li v-for="event in year.events" :key="event.id">
                <RouterLink v-if="event.open" :to="{ path: `/${lang}/dashboard/events/overview`, query: { eventId: event.id } }">{{ eventLine(event) }}</RouterLink>
                <span v-else>{{ eventLine(event) }}</span>
              </li>
            </ul>
          </template>
          <p v-if="!card.events.length" class="none">{{ t('clientCard.noEvents') }}</p>
        </section>

        <ClientContracts :client-id="card.id" :may-write="mayEdit && seesAmounts" :people="people" />
        <ClientSpaces :card="card" :may-edit="mayEdit" />
        <ClientTalks :client-id="card.id" :may-edit="mayEdit" />

        <section>
          <h4>{{ t('clientCard.requests') }}</h4>
          <ul>
            <li v-for="one in card.requests" :key="one.request.id">
              <span class="what"><b>{{ one.request.name }}</b>
                <small>{{ [t(`crm.stage${one.request.stage}`), dayText(one.at, locale), one.request.contactName !== card.name && one.request.contactName].filter(Boolean).join(' · ') }}</small></span>
            </li>
          </ul>
          <p v-if="!card.requests.length" class="none">{{ t('clientCard.noRequests') }}</p>
        </section>
      </template>
    </div>
    <p v-else-if="!error" role="status">{{ t('common.loading') }}</p>

    <template v-if="other" #footer>
      <button type="button" class="act" :disabled="busy" @click="other = null">{{ t('common.cancel') }}</button>
      <button type="button" class="act act--main" :disabled="busy" data-testid="client-merge" @click="merge">{{ t('clientCard.merge') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/**
 * One client's card (AG-68): their people, requests, and events over the years.
 * Two cards are joined only here, after both have been looked at.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import ClientContracts from '@/components/agency/ClientContracts.vue'
import ClientSpaces from '@/components/agency/ClientSpaces.vue'
import ClientTalks from '@/components/agency/ClientTalks.vue'
import ContactFields from '@/components/agency/ContactFields.vue'
import { crmService } from '@/services/crm.service'
import { getErrorMessage } from '@/services/apiError'
import { confirmDialog } from '@/composables/useConfirm'
import { dayText } from '@/composables/useAdminNames'

const props = defineProps({
  clientId: { type: String, default: '' },
  /** A card for somebody who has not asked for anything yet. */
  creating: { type: Boolean, default: false },
  mayEdit: { type: Boolean, default: false },
  mayCreateEvents: { type: Boolean, default: false },
  seesAmounts: { type: Boolean, default: false },
  /** Who may answer for a client's papers. */
  people: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'changed', 'opened', 'request', 'event'])
const { t, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params?.lang || 'mk')

const card = ref(null)
const other = ref(null)
const keepId = ref('')
const editing = ref(false)
const contact = ref(null)
const busy = ref(false)
const error = ref('')
const form = reactive({ kind: 'PERSON', name: '', notes: '' })

const unwrap = (response) => response?.data ?? response
const lineOf = (person) => [person.name, person.role, person.phone, person.email].filter(Boolean).join(' · ')
const eventLine = (event) => [event.name || t('organizerOverview.untitled'), event.date && dayText(event.date, locale.value), event.cancelled && t('agencyCalendar.cancelled')]
  .filter(Boolean).join(' · ')
const years = computed(() => {
  const found = new Map()
  for (const event of card.value?.events ?? []) {
    const key = event.date?.slice(0, 4) ?? ''
    found.set(key, [...(found.get(key) ?? []), event])
  }
  return [...found].map(([key, events]) => ({ key, events }))
})
const kept = computed(() => (keepId.value === other.value?.id ? other.value : card.value))
const leaving = computed(() => (keepId.value === other.value?.id ? card.value : other.value))

watch(() => [props.clientId, props.creating], async ([id, creating]) => {
  // The card just saved or joined is already the one asked for.
  if (id && card.value?.id === id) return
  card.value = null
  other.value = null
  contact.value = null
  editing.value = false
  error.value = ''
  if (creating) Object.assign(form, { kind: 'PERSON', name: '', notes: '' })
  if (!id) return
  try {
    const read = unwrap(await crmService.client(id))
    if (props.clientId === id) card.value = read
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}, { immediate: true })

/** Stays open with what was typed when it is refused. */
async function run(action) {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  try {
    card.value = unwrap(await action())
    emit('changed')
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

function edit() {
  Object.assign(form, { kind: card.value.kind, name: card.value.name, notes: card.value.notes ?? '' })
  editing.value = true
}
async function save() {
  if (!form.name) return
  const made = props.creating
  if (!await run(() => (made ? crmService.createClient({ ...form }) : crmService.updateClient(card.value.id, { ...form })))) return
  editing.value = false
  if (made) emit('opened', card.value.id)
}
async function saveContact() {
  const { id, ...details } = contact.value
  if (!details.name) return
  if (await run(() => crmService.saveContact(card.value.id, id, details))) contact.value = null
}
async function remove(person) {
  if (!await confirmDialog(t('clientCard.confirmRemove', { name: person.name }), { danger: true })) return
  await run(() => crmService.removeContact(card.value.id, person.id))
}

async function preview(id) {
  busy.value = true
  error.value = ''
  try {
    other.value = unwrap(await crmService.client(id))
    keepId.value = card.value.id
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
async function merge() {
  if (!await run(() => crmService.mergeClients(kept.value.id, leaving.value.id))) return
  other.value = null
  emit('opened', card.value.id)
}
</script>

<style scoped>
.cc { display: grid; gap: 18px; }
.cc p { margin: 0; }
.cc h4 { margin: 0 0 6px; font-size: 16px; }
.cc h5 { margin: 8px 0 0; color: var(--ink-3); font-size: 14px; }
.cc ul { margin: 0; padding: 0; list-style: none; }
.cc li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; padding: 8px 0; border-top: 1px solid var(--line, #ddd); overflow-wrap: anywhere; }
.cc li:first-child { border-top: 0; }
.cc li a { display: inline-flex; align-items: center; min-height: 32px; color: inherit; text-decoration: underline; }
.cc li .edit { flex: 1 1 100%; }
.what { flex: 1 1 200px; min-width: 0; }
.what small, .side small { display: block; opacity: 0.8; font-size: 14px; }
.what .reach { display: flex; flex-wrap: wrap; gap: 0 14px; opacity: 1; }
.none { opacity: 0.75; }
.facts { display: grid; gap: 6px; }
.kind { opacity: 0.8; font-size: 14px; }
.notes { white-space: pre-line; overflow-wrap: anywhere; }
.do { display: flex; flex-wrap: wrap; gap: 8px; }
.matches { padding: 12px; border: 1px solid var(--gold-deep, #8a6420); border-radius: 12px; }
.matches p { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.cc fieldset { display: grid; gap: 10px; margin: 0; padding: 0; border: 0; }
.cc legend { padding: 0; font-weight: 600; }
.side { display: flex; gap: 10px; align-items: flex-start; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; overflow-wrap: anywhere; cursor: pointer; }
.side:has(input:checked) { border-color: var(--brand); }
.edit { display: grid; gap: 10px; }
.edit :deep(label), .edit label { display: grid; gap: 4px; font-size: 14px; }
.edit :deep(input), .edit input, .edit select, .edit textarea { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.edit textarea { padding: 10px 12px; }
.act, .cc :deep(.act) { min-height: 40px; padding: 0 16px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.act--main, .cc :deep(.act--main) { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
.act:disabled { opacity: 0.6; cursor: default; }
.error { margin: 0 0 12px; color: #a4312a; }
</style>
