<template>
  <section class="guests" data-testid="space-guests">
    <h2>{{ t('clientGuests.title') }}</h2>
    <dl>
      <div v-for="key in ['confirmed', 'waiting', 'declined', 'total']" :key="key"><dt>{{ t(`clientGuests.${key}`) }}</dt><dd>{{ guests.counts[key] }}</dd></div>
    </dl>

    <template v-if="guests.list">
      <ul v-if="guests.changes.length" class="changes">
        <li v-for="one in guests.changes" :key="one.id" data-testid="guest-change">
          <p><b>{{ one.before.name }}</b> <span class="state">{{ t(`clientGuests.state.${one.status}`) }}</span></p>
          <p v-for="line in guestDifferences(one, t)" :key="line.what">{{ line.what }}: {{ line.from }} → <b>{{ line.to }}</b></p>
          <p v-if="one.answer" class="quiet">{{ one.answer }}</p>
          <button v-if="may && one.status === 'WAITING'" type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="guest-withdraw" @click="$emit('withdraw', one.id)">{{ t('clientGuests.withdraw') }}</button>
        </li>
      </ul>

      <label v-if="guests.list.length > 10" class="find">{{ t('clientGuests.find') }}<input v-model.trim="text" type="search" /></label>
      <ul>
        <li v-for="guest in found.slice(0, shown)" :key="guest.id" data-testid="space-guest">
          <div class="line">
            <span>{{ guest.name }}<small>{{ [guest.group, guest.people > 1 && t('clientGuests.people', { n: guest.people }), t(`clientGuests.status.${guest.status ?? 'PENDING'}`), guest.table || t('clientGuests.noTable')].filter(Boolean).join(' · ') }}</small></span>
            <button v-if="may && form?.id !== guest.id" type="button" class="btn btn-ghost btn-sm" :disabled="busy" :aria-label="`${t('clientGuests.suggest')}: ${guest.name}`" @click="start(guest)">{{ t('clientGuests.suggest') }}</button>
          </div>
          <form v-if="form?.id === guest.id" novalidate data-testid="guest-form" @submit.prevent="send">
            <label>{{ t('clientGuests.name') }}<input v-model="form.name" type="text" maxlength="255" :disabled="busy" /></label>
            <label>{{ t('clientGuests.comes') }}
              <select v-model="form.status" :disabled="busy">
                <option v-if="!DECIDED.includes(guest.status)" :value="guest.status">{{ t(`clientGuests.status.${guest.status ?? 'PENDING'}`) }}</option>
                <option v-for="status in DECIDED" :key="status" :value="status">{{ t(`clientGuests.status.${status}`) }}</option>
              </select></label>
            <label>{{ t('clientGuests.table') }}
              <select v-model="form.tableId" :disabled="busy">
                <option :value="null">{{ t('clientGuests.noTable') }}</option>
                <option v-for="table in guests.tables" :key="table.id" :value="table.id">{{ table.title }}{{ table.free == null ? '' : ` (${t('clientGuests.free', { n: table.free })})` }}</option>
              </select></label>
            <label>{{ t('clientGuests.note') }}<input v-model="form.note" type="text" maxlength="500" :disabled="busy" /></label>
            <p class="quiet">{{ t('clientGuests.means') }}</p>
            <p class="acts"><button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !form.name.trim() || same(guest)" data-testid="guest-send">{{ t('clientGuests.send') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="form = null">{{ t('common.cancel') }}</button></p>
          </form>
        </li>
      </ul>
      <button v-if="found.length > shown" type="button" class="btn btn-ghost btn-sm" @click="shown += PAGE">{{ t('clientGuests.more', { n: found.length - shown }) }}</button>
    </template>
  </section>
</template>

<script setup>
/** The guests as a client sees them; a wish goes to the agency and changes nothing by itself (AG-79). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { guestDifferences } from '@/utils/guestDifferences'

const DECIDED = ['CONFIRMED', 'DECLINED']
const PAGE = 50

const props = defineProps({
  guests: { type: Object, required: true },
  may: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['ask', 'withdraw'])
const { t, locale } = useI18n()

const text = ref('')
const shown = ref(PAGE)
const form = ref(null)
const found = computed(() => {
  const words = text.value.toLocaleLowerCase(locale.value)
  return props.guests.list.filter((one) => `${one.name} ${one.group ?? ''}`.toLocaleLowerCase(locale.value).includes(words))
})
watch(text, () => { shown.value = PAGE })
/** What was written stays when it was refused. */
watch(() => props.guests.changes, () => { form.value = null })

const start = (guest) => { form.value = { id: guest.id, name: guest.name, status: guest.status, tableId: guest.tableId, note: '' } }
const same = (guest) => form.value.name.trim() === guest.name && form.value.status === guest.status && form.value.tableId === guest.tableId

function send() {
  const { id, name, status, tableId, note } = form.value
  emit('ask', id, { name: name.trim(), status, tableId, note: note.trim() || null })
}
</script>

<style scoped>
.guests { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
.guests h2, .guests p, .guests dl, .guests dd { margin: 0; }
.guests h2 { font-size: 18px; }
.guests dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
.guests dt { color: var(--ink-3); font-size: 14px; }
.guests dd { font-size: 24px; font-weight: 600; }
.guests ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.guests li { display: grid; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid var(--line, #ddd); overflow-wrap: anywhere; }
.changes li { padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.line { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.line > span { min-width: 0; }
.line .btn { flex: none; }
.guests small { display: block; }
.guests small, .quiet { color: var(--ink-3); font-size: 14px; }
.state { padding: 2px 10px; border: 1px solid var(--line, #ddd); border-radius: 999px; font-size: 13px; }
.guests form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 10px; }
.guests form p { grid-column: 1 / -1; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
.guests label { display: grid; gap: 4px; font-size: 14px; font-weight: 600; }
.guests input, .guests select { width: 100%; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.guests .btn { justify-self: start; }
</style>
