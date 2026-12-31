<template>
  <section v-if="allowed" class="mine card" data-testid="vendor-contacts">
    <header>
      <div><h2>{{ t('vendorContacts.title') }}</h2><p>{{ t('vendorContacts.hint') }}</p></div>
      <button v-if="!form" type="button" class="btn btn-ghost btn-sm" data-testid="contact-add" @click="open()">{{ t('vendorContacts.add') }}</button>
    </header>
    <ul v-if="contacts.length">
      <li v-for="one in contacts" :key="one.id">
        <div><b>{{ one.name }}</b> <span>{{ t(`vendorType.${one.type}`) }}</span>
          <small><a v-if="one.phone" :href="`tel:${one.phone.replace(/[^+\d]/g, '')}`">{{ one.phone }}</a> <a v-if="one.email" :href="`mailto:${one.email}`">{{ one.email }}</a></small>
          <small v-if="one.note">{{ one.note }}</small></div>
        <div class="acts">
          <button type="button" class="link" @click="open(one)">{{ t('ownVendors.edit') }}</button>
          <button type="button" class="link" :disabled="busy" :aria-label="`${t('common.delete')}: ${one.name}`" @click="remove(one)">{{ t('common.delete') }}</button>
        </div>
      </li>
    </ul>
    <form v-if="form" @submit.prevent="save">
      <label>{{ t('vendorContacts.name') }} *<input ref="first" v-model.trim="form.name" required maxlength="160" /></label>
      <label>{{ t('vendorContacts.type') }} *<select v-model="form.type" required>
        <option value="" disabled>{{ t('vendorJoin.choose') }}</option>
        <option v-for="type in types" :key="type" :value="type">{{ t(`vendorType.${type}`) }}</option>
      </select></label>
      <label>{{ t('vendorContacts.phone') }}<input v-model.trim="form.phone" type="tel" maxlength="40" /></label>
      <label>{{ t('vendorContacts.email') }}<input v-model.trim="form.email" type="email" maxlength="200" /></label>
      <label class="wide">{{ t('vendorContacts.note') }}<input v-model.trim="form.note" maxlength="500" /></label>
      <div class="acts wide">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">{{ t('common.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="form = null">{{ t('common.cancel') }}</button>
      </div>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** A vendor the organizer already has: private to this event, no account and no invitation (VD-12). */
import { nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { confirmDialog } from '@/composables/useConfirm'
import { useVendorTypes } from '@/composables/usePublicCatalog'
import { getErrorMessage } from '@/services/apiError'
import { vendorContactsService } from '@/services/vendorContacts.service'

const props = defineProps({ eventId: { type: String, required: true }, startOpen: { type: Boolean, default: false } })
const { t } = useI18n()
const { codes: types, load: loadTypes } = useVendorTypes()
const allowed = ref(false)
const contacts = ref([])
const form = ref(null)
const first = ref(null)
const busy = ref(false)
const error = ref('')

async function run(work) {
  busy.value = true
  error.value = ''
  try {
    contacts.value = await work()
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  loadTypes()
  // Who only looks at the event has no contacts to keep.
  vendorContactsService.list(props.eventId).then((found) => {
    contacts.value = Array.isArray(found) ? found : []
    allowed.value = true
    if (props.startOpen) open()
  }).catch((failure) => {
    if ((failure?.status ?? failure?.response?.status) === 403) return
    allowed.value = true
    error.value = getErrorMessage(failure)
  })
})

async function open(one) {
  form.value = { id: one?.id, name: one?.name ?? '', type: one?.type ?? '', phone: one?.phone ?? '', email: one?.email ?? '', note: one?.note ?? '' }
  await nextTick()
  first.value?.focus()
}

async function save() {
  if (!form.value.phone && !form.value.email) {
    error.value = t('vendorContacts.needContact')
    return
  }
  const { id, ...contact } = form.value
  const body = { ...contact, email: contact.email || null }
  if (await run(() => (id ? vendorContactsService.change(props.eventId, id, body) : vendorContactsService.add(props.eventId, body)))) form.value = null
}

async function remove(one) {
  if (await confirmDialog(t('vendorContacts.removeSure', { name: one.name }), { danger: true, confirmLabel: t('common.delete') })) {
    await run(() => vendorContactsService.remove(props.eventId, one.id))
  }
}
</script>

<style scoped>
.mine { margin: 0 0 24px; padding: 18px; }
header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
h2 { margin: 0; font-size: 20px; }
header p { margin: 4px 0 0; color: var(--ink-3); font-size: 13.5px; }
ul { margin: 12px 0 0; padding: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; padding: 12px 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
li span, small { color: var(--ink-3); font-size: 13.5px; }
small { display: block; margin-top: 2px; }
form { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); }
label { color: var(--ink-3); font-size: 13px; font-weight: 600; }
input, select { display: block; width: 100%; min-height: 44px; margin-top: 4px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; font-size: 15px; }
.wide { grid-column: 1 / -1; }
.acts { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.link { min-height: 40px; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; text-decoration: underline; cursor: pointer; }
.error { color: var(--rose-ink); }
</style>
