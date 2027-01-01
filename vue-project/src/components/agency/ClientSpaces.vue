<template>
  <section class="spaces" data-testid="client-spaces">
    <h4>{{ t('clientSpaces.title') }}</h4>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="rows && !rows.length" class="quiet">{{ t('clientSpaces.none') }}</p>

    <ul v-if="rows?.length">
      <li v-for="row in rows" :key="row.id" data-testid="space-row">
        <p class="row"><b>{{ row.title }}</b><span :class="['state', row.state]">{{ t(`clientSpaces.state.${row.state}`) }}</span></p>
        <p class="quiet">{{ [row.name, row.email, t(`clientSpaces.level.${row.level}`), row.until && `${t('clientSpaces.until')}: ${dayText(row.until, locale)}`].filter(Boolean).join(' · ') }}</p>
        <p v-if="mayEdit && row.mine" class="acts">
          <button type="button" class="act" :disabled="busy" data-testid="space-share" @click="openDesk(row)">{{ t('clientSpaces.choose') }}</button>
          <button v-if="row.state === 'WAITING'" type="button" class="act" :disabled="busy" @click="again(row)">{{ t('clientSpaces.again') }}</button>
          <button type="button" class="act" :disabled="busy" @click="edit(row)">{{ t('common.edit') }}</button>
          <button type="button" class="act" :disabled="busy" data-testid="space-close" @click="close(row)">{{ t('clientSpaces.close') }}</button>
        </p>

        <div v-if="desk?.space.id === row.id" class="desk" data-testid="space-desk">
          <fieldset v-for="group in groups" :key="group.kind" :disabled="busy">
            <legend>{{ t(`clientSpaces.kind.${group.kind}`) }}</legend>
            <label v-for="choice in group.choices" :key="choice.id" class="tick">
              <input v-model="picked" type="checkbox" :value="keyOf(choice)" />
              <span>{{ choice.title }}<small v-if="choice.detail">{{ detail(choice) }}</small></span>
            </label>
          </fieldset>
          <p v-if="!groups.length" class="quiet">{{ t('clientSpaces.nothing') }}</p>
          <p v-if="unseen" class="quiet">{{ t('clientSpaces.unseen', { n: unseen }, unseen) }}</p>
          <p class="acts">
            <button type="button" class="act" :disabled="busy" data-testid="space-preview" @click="look">{{ t('clientSpaces.preview') }}</button>
            <button type="button" class="act act--main" :disabled="busy || !groups.length" data-testid="space-save" @click="share">{{ t('clientSpaces.share') }}</button>
            <button type="button" class="act" :disabled="busy" @click="desk = null">{{ t('common.close') }}</button>
          </p>
          <div v-if="seen" class="seen" data-testid="space-seen">
            <p class="quiet">{{ t('clientSpaces.asSeen', { name: row.name || row.email }) }}</p>
            <ClientSpaceView :view="seen" preview />
          </div>
        </div>
      </li>
    </ul>

    <p v-if="link" class="link">{{ t(link.sent ? 'clientSpaces.sent' : 'clientSpaces.notSent') }} <button type="button" class="act" @click="copy">{{ t(copied ? 'clientSpaces.copied' : 'clientSpaces.copy') }}</button></p>

    <form v-if="form" class="form" novalidate @submit.prevent="save">
      <label v-if="!form.id" class="wide"><span>{{ t('clientSpaces.about') }}</span>
        <select v-model="form.about" :disabled="busy" data-testid="space-about">
          <option v-for="one in abouts" :key="one.key" :value="one.key">{{ one.label }}</option>
        </select></label>
      <label v-if="!form.id && contacts.length" class="wide"><span>{{ t('clientSpaces.person') }}</span>
        <select :disabled="busy" @change="pickPerson($event.target.value)"><option value="">{{ t('clientSpaces.another') }}</option>
          <option v-for="one in contacts" :key="one.id" :value="one.id">{{ one.name }} · {{ one.email }}</option></select></label>
      <label v-if="!form.id"><span>{{ t('clientSpaces.email') }}</span><input v-model.trim="form.email" type="email" maxlength="255" :disabled="busy" data-testid="space-email" /></label>
      <label><span>{{ t('clientSpaces.name') }}</span><input v-model.trim="form.name" type="text" maxlength="160" :disabled="busy" /></label>
      <label><span>{{ t('clientSpaces.may') }}</span>
        <select v-model="form.level" :disabled="busy"><option v-for="level in ['VIEW', 'DECIDE']" :key="level" :value="level">{{ t(`clientSpaces.level.${level}`) }}</option></select></label>
      <label><span>{{ t('clientSpaces.until') }}</span><input v-model="form.until" type="date" :min="localToday()" :disabled="busy" /></label>
      <p class="quiet wide">{{ t('clientSpaces.hint') }}</p>
      <p class="acts wide"><button type="submit" class="act act--main" :disabled="busy || (!form.id && (!form.email || !form.about))" data-testid="space-save-person">{{ t(form.id ? 'common.save' : 'clientSpaces.invite') }}</button>
        <button type="button" class="act" :disabled="busy" @click="form = null">{{ t('common.cancel') }}</button></p>
    </form>
    <button v-else-if="mayEdit && rows && abouts.length" type="button" class="act" data-testid="space-new" @click="edit(null)">+ {{ t('clientSpaces.add') }}</button>
  </section>
</template>

<script setup>
/** Who at this client is let in, for how long, and what each of them sees (AG-75, AG-76). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ClientSpaceView from '@/components/clientspace/ClientSpaceView.vue'
import { dayText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { localToday } from '@/composables/useLeadPipeline'
import { inviteLink } from '@/services/agencyInvite.service'
import { getErrorMessage } from '@/services/apiError'
import { clientSpacesService } from '@/services/clientSpaces.service'

const KINDS = ['OFFER', 'CONTRACT', 'PAYMENTS', 'FILE', 'GALLERY', 'GUEST_COUNTS', 'GUEST_LIST', 'TASK']

const props = defineProps({
  /** The client's card: people, requests and events. */
  card: { type: Object, required: true },
  mayEdit: { type: Boolean, default: false },
})
const { t, locale } = useI18n()

const rows = ref(null)
const error = ref('')
const busy = ref(false)
const form = ref(null)
const link = ref(null)
const copied = ref(false)
const desk = ref(null)
const picked = ref([])
const seen = ref(null)

const contacts = computed(() => props.card.contacts.filter((one) => one.email))
/** An event, or a request that is not won and not lost: a won one is about its event. */
const abouts = computed(() => [
  ...props.card.events.filter((one) => one.open).map((one) => ({ key: `event:${one.id}`, label: [one.name, one.date && dayText(one.date, locale.value)].filter(Boolean).join(' · ') })),
  ...props.card.requests.filter((one) => !['WON', 'LOST'].includes(one.request.stage)).map((one) => ({ key: `lead:${one.request.id}`, label: `${t('clientSpaces.request')}: ${one.request.name}` })),
])

const keyOf = (item) => `${item.kind}:${item.id}`
const groups = computed(() => KINDS.map((kind) => ({ kind, choices: desk.value.choices.filter((one) => one.kind === kind) })).filter((one) => one.choices.length))
/** Shared by somebody with more rights: said, not shown. */
const unseen = computed(() => desk.value.shared.filter((one) => !desk.value.choices.some((choice) => keyOf(choice) === keyOf(one))).length)
const items = () => desk.value.choices.filter((one) => picked.value.includes(keyOf(one))).map(({ kind, id }) => ({ kind, id }))

function detail(choice) {
  if (choice.kind === 'OFFER' || choice.kind === 'FILE') return t('offers.version', { n: choice.detail })
  return choice.kind === 'CONTRACT' ? t(`contracts.status.${choice.detail}`) : dayText(choice.detail, locale.value)
}

watch(() => props.card.id, () => {
  rows.value = null
  form.value = null
  desk.value = null
  link.value = null
  run(() => clientSpacesService.of(props.card.id), (data) => { rows.value = data ?? [] })
}, { immediate: true })

/** An answer for a card that is no longer open is dropped. */
async function run(ask, done) {
  const client = props.card.id
  busy.value = true
  error.value = ''
  try {
    const answer = await ask()
    if (client === props.card.id) done(answer?.data)
  } catch (failure) {
    if (client === props.card.id) error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function edit(row) {
  link.value = null
  form.value = row
    ? { id: row.id, name: row.name ?? '', level: row.level, until: row.until ?? '' }
    : { id: '', about: abouts.value[0].key, email: '', name: '', level: 'DECIDE', until: '' }
}

function pickPerson(id) {
  const person = contacts.value.find((one) => one.id === id)
  Object.assign(form.value, { email: person?.email ?? '', name: person?.name ?? '' })
}

function save() {
  const { id, about, email, name, level, until } = form.value
  const details = { name: name || null, level, until: until || null }
  if (id) {
    return run(() => clientSpacesService.change(id, details), (data) => { rows.value = data; form.value = null })
  }
  const [kind, target] = about.split(':')
  return run(() => clientSpacesService.invite(props.card.id, { ...details, email, eventId: kind === 'event' ? target : null, leadId: kind === 'lead' ? target : null }), invited)
}

function invited(data) {
  rows.value = data.spaces
  form.value = null
  copied.value = false
  link.value = data
}

const again = (row) => run(() => clientSpacesService.inviteAgain(row.id), invited)

async function copy() {
  try {
    await navigator.clipboard.writeText(inviteLink(link.value.token, locale.value))
    copied.value = true
  } catch {
    error.value = inviteLink(link.value.token, locale.value)
  }
}

async function close(row) {
  if (!await confirmDialog(t('clientSpaces.confirmClose', { name: row.name || row.email }), { danger: true, confirmLabel: t('clientSpaces.close') })) return
  await run(() => clientSpacesService.close(row.id), (data) => { rows.value = data; desk.value = null; link.value = null })
}

function show(data) {
  desk.value = data
  picked.value = data.shared.map(keyOf)
}

const openDesk = (row) => { seen.value = null; return run(() => clientSpacesService.desk(row.id), show) }
const look = () => run(() => clientSpacesService.preview(desk.value.space.id, items()), (data) => { seen.value = data })
const share = () => run(() => clientSpacesService.share(desk.value.space.id, items()), (data) => { show(data); seen.value = data.view })
</script>

<style scoped>
.spaces { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; justify-items: start; }
.spaces h4 { margin: 0; font-size: 16px; }
.spaces p { margin: 0; overflow-wrap: anywhere; }
.spaces > ul { display: grid; gap: 10px; width: 100%; margin: 0; padding: 0; list-style: none; }
.spaces > ul > li { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.quiet, small { color: var(--ink-3); font-size: 13.5px; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.state { padding: 2px 10px; border: 1px solid var(--line, #ddd); border-radius: 999px; font-size: 13px; font-weight: 600; }
.state.OPEN { border-color: var(--ivy); color: var(--ivy); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.act { display: inline-flex; align-items: center; min-height: 40px; padding: 4px 16px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.act--main { border-color: var(--brand); background: var(--brand); color: var(--on-ivy); }
.act:disabled { opacity: 0.6; cursor: default; }
.desk { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 6px; padding-top: 12px; border-top: 1px solid var(--line, #ddd); }
.desk fieldset { display: grid; gap: 2px; min-width: 0; max-height: 260px; margin: 0; padding: 0; overflow-y: auto; border: 0; }
.desk legend { padding: 0; font-weight: 600; }
.tick { display: flex; align-items: center; gap: 10px; min-height: 40px; }
.tick input { flex: none; width: 20px; height: 20px; }
.tick small { display: block; }
.seen { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 12px; border: 1px dashed var(--line, #bbb); border-radius: 12px; }
.link { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; width: 100%; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.wide { grid-column: 1 / -1; }
.form label { display: grid; align-content: start; gap: 4px; font-size: 14px; }
.form input, .form select { width: 100%; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
@media (max-width: 520px) { .form { grid-template-columns: minmax(0, 1fr); } }
</style>
