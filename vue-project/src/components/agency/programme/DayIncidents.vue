<template>
  <section class="board" data-testid="incidents">
    <header>
      <h2>{{ t('incidents.title') }}</h2>
      <button type="button" class="go" data-testid="incident-add" @click="edit(null)">{{ t('incidents.add') }}</button>
    </header>
    <p class="muted">{{ t('incidents.hint') }}</p>
    <p v-if="problem" class="err" role="alert">{{ problem }}</p>
    <p v-if="loaded && !incidents.length" class="muted">{{ t('incidents.empty') }}</p>

    <ul v-if="incidents.length">
      <li v-for="one in incidents" :key="one.id" :class="{ closed: one.closedAt }" data-testid="incident">
        <div>
          <b>{{ one.title }}</b>
          <small><span :class="['level', one.urgency.toLowerCase()]">{{ t(`incidents.urgency.${one.urgency}`) }}</span><template v-if="one.responsible"> · {{ one.responsible }}</template><template v-if="one.dueAt"> · {{ t('incidents.until', { at: momentText(one.dueAt, locale) }) }}</template></small>
          <small v-if="one.note">{{ one.note }}</small>
          <small v-if="one.closedAt" data-testid="incident-solution">{{ t('incidents.closedAt', { at: momentText(one.closedAt, locale) }) }}: {{ one.solution }}</small>
        </div>
        <div class="acts">
          <template v-if="!one.closedAt">
            <button type="button" :aria-label="`${t('incidents.close')}: ${one.title}`" data-testid="incident-close" @click="closing = one; solution = ''; wrong = ''">{{ t('incidents.close') }}</button>
            <button type="button" :aria-label="`${t('common.edit')}: ${one.title}`" @click="edit(one)">{{ t('common.edit') }}</button>
          </template>
          <button v-else type="button" :disabled="busy" :aria-label="`${t('incidents.reopen')}: ${one.title}`" data-testid="incident-reopen" @click="run(() => incidentsService.reopen(eventId, one.id))">{{ t('incidents.reopen') }}</button>
        </div>
      </li>
    </ul>

    <h3>{{ t('incidents.contacts') }}</h3>
    <ul v-if="contacts.length">
      <li v-for="one in contacts" :key="one.id" data-testid="urgent-contact">
        <div><b>{{ one.name }}</b><small v-if="one.role">{{ one.role }}</small></div>
        <div class="acts">
          <a :href="callLink(one.phone)">{{ one.phone }}</a>
          <button type="button" :disabled="busy" :aria-label="`${t('common.delete')}: ${one.name}`" @click="removeContact(one)">{{ t('common.delete') }}</button>
        </div>
      </li>
    </ul>
    <form class="contact" @submit.prevent="addContact">
      <label>{{ t('incidents.contactName') }}<input v-model="contact.name" maxlength="160" required data-testid="contact-name" /></label>
      <label>{{ t('incidents.contactRole') }}<input v-model="contact.role" maxlength="160" /></label>
      <label>{{ t('incidents.contactPhone') }}<input v-model="contact.phone" type="tel" maxlength="40" required data-testid="contact-phone" /></label>
      <button type="submit" :disabled="busy" data-testid="contact-add">{{ t('incidents.contactAdd') }}</button>
    </form>

    <BaseModal :open="editing" :title="t(form.id ? 'incidents.edit' : 'incidents.add')" @close="editing = false">
      <form class="form" @submit.prevent="save">
        <label>{{ t('incidents.what') }}<input v-model="form.title" maxlength="300" required data-testid="incident-title" /></label>
        <label>{{ t('incidents.level') }}<select v-model="form.urgency" data-testid="incident-urgency"><option v-for="one in ['URGENT', 'NORMAL', 'LOW']" :key="one" :value="one">{{ t(`incidents.urgency.${one}`) }}</option></select></label>
        <label>{{ t('incidents.responsible') }}<input v-model="form.responsible" maxlength="160" /></label>
        <label>{{ t('incidents.due') }}<input v-model="form.due" type="datetime-local" /></label>
        <label>{{ t('incidents.note') }}<textarea v-model="form.note" maxlength="2000" rows="3" /></label>
        <p v-if="wrong" class="err" role="alert">{{ wrong }}</p>
        <button type="submit" class="go" :disabled="busy" data-testid="incident-save">{{ t('common.save') }}</button>
      </form>
    </BaseModal>
    <BaseModal :open="Boolean(closing)" :title="t('incidents.closeTitle', { name: closing?.title ?? '' })" @close="closing = null">
      <form class="form" @submit.prevent="close">
        <label>{{ t('incidents.solution') }}<textarea v-model="solution" maxlength="2000" rows="3" required data-testid="incident-solved" /></label>
        <p v-if="wrong" class="err" role="alert">{{ wrong }}</p>
        <button type="submit" class="go" :disabled="busy" data-testid="incident-close-confirm">{{ t('incidents.close') }}</button>
      </form>
    </BaseModal>
  </section>
</template>

<script setup>
/** What went wrong and whom to call (AG-105): the team's page only, never a guest's or client's. */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { incidentsService } from '@/services/incidents.service'
import { callLink } from '@/utils/callLink'

const props = defineProps({ eventId: { type: String, required: true } })
const { t, locale } = useI18n()

const incidents = ref([])
const contacts = ref([])
const loaded = ref(false)
const busy = ref(false)
const problem = ref('')
const wrong = ref('')
const editing = ref(false)
const closing = ref(null)
const solution = ref('')
const form = reactive({ id: null, title: '', urgency: 'NORMAL', responsible: '', due: '', note: '' })
const contact = reactive({ name: '', role: '', phone: '' })

onMounted(() => run(() => incidentsService.board(props.eventId)))

/** @returns whether it went through */
async function run(what, fault = problem) {
  if (busy.value) return false
  busy.value = true
  fault.value = ''
  try {
    const board = await what()
    incidents.value = board?.incidents ?? []
    contacts.value = board?.contacts ?? []
    loaded.value = true
    return true
  } catch (error) {
    fault.value = getErrorMessage(error)
    return false
  } finally {
    busy.value = false
  }
}

/** The moment as the clock on the wall says it, for the field. */
function local(at) {
  if (!at) return ''
  const date = new Date(at)
  return new Date(date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function edit(one) {
  wrong.value = ''
  Object.assign(form, { id: one?.id ?? null, title: one?.title ?? '', urgency: one?.urgency ?? 'NORMAL', responsible: one?.responsible ?? '', due: local(one?.dueAt), note: one?.note ?? '' })
  editing.value = true
}

async function save() {
  const { id, due, ...rest } = form
  if (await run(() => incidentsService.save(props.eventId, id, { ...rest, dueAt: due ? new Date(due).toISOString() : null }), wrong)) editing.value = false
}

async function close() {
  if (await run(() => incidentsService.close(props.eventId, closing.value.id, solution.value), wrong)) closing.value = null
}

async function addContact() {
  if (await run(() => incidentsService.addContact(props.eventId, { ...contact }))) Object.assign(contact, { name: '', role: '', phone: '' })
}

async function removeContact(one) {
  if (await confirmDialog(t('incidents.contactRemove', { name: one.name }), { danger: true })) await run(() => incidentsService.removeContact(props.eventId, one.id))
}
</script>

<style scoped>
.board { margin-top: 24px; padding: 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
h2, h3 { margin: 0; font-size: 18px; }
h3 { margin-top: 22px; font-size: 16px; }
.muted, small { color: var(--ink-3); font-size: 14px; }
small { display: block; margin-top: 3px; white-space: pre-line; }
.err { color: var(--rose-ink); font-weight: 600; }
ul { margin: 8px 0 0; padding: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 0; border-top: 1px solid var(--line); }
li > div:first-child { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
li.closed b { color: var(--ink-3); text-decoration: line-through; }
.level { font-weight: 600; }
.level.urgent { color: var(--rose-ink); }
.acts { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.acts a { display: inline-flex; align-items: center; min-height: 44px; color: inherit; font-weight: 600; }
button { min-height: 44px; padding: 0 16px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
button.go { border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy, #fff); font-weight: 600; }
button:disabled { opacity: 0.6; }
.contact { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); align-items: end; gap: 10px; margin-top: 12px; }
.form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
label { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; color: var(--ink-2); font-size: 14px; }
input, select, textarea { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--ink); font: inherit; font-size: 16px; }
</style>
