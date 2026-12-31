<template>
  <section class="client-talks" data-testid="client-talks">
    <h4>{{ t('clientTalks.withClient') }}<small v-if="unread"> · {{ t('clientTalks.unread', { n: unread }, unread) }}</small></h4>
    <p class="quiet">{{ t('clientTalks.notNotes') }}</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>

    <TalkList v-if="talks.length" :talks="talks" :opened="opened" @open="opened = $event">
      <template #default="{ talk }">
        <p v-if="mayEdit && talk.people.length" class="people">
          <button v-for="one in talk.people" :key="one.spaceId" type="button" class="act" :disabled="busy" data-testid="talk-remove" @click="remove(talk, one)">{{ t('clientTalks.remove', { name: one.name }) }}</button>
        </p>
        <TalkThread :key="`${talk.id}:${talk.people.length}`" :talk-id="talk.id" :side="agencyTalks" :may-write="mayEdit" @seen="talk.unread = false" @gone="load" />
      </template>
    </TalkList>

    <form v-if="form" class="form" novalidate @submit.prevent="start">
      <label>{{ t('clientTalks.about') }}
        <select v-model="form.topic" :disabled="busy" data-testid="talk-topic">
          <option v-for="one in topics" :key="one.key" :value="one.key">{{ one.label }}</option>
        </select></label>
      <fieldset :disabled="busy">
        <legend>{{ t('clientTalks.whom') }}</legend>
        <label v-for="one in topic.people" :key="one.spaceId" class="tick"><input v-model="form.people" type="checkbox" :value="one.spaceId" /><span>{{ one.name }}</span></label>
      </fieldset>
      <p class="quiet" data-testid="talk-readers">{{ t('clientTalks.willRead') }}: <b>{{ readers }}</b></p>
      <label>{{ t('clientTalks.message') }}<textarea v-model="form.body" rows="3" maxlength="4000" :disabled="busy" data-testid="talk-first"></textarea></label>
      <p class="acts"><button type="submit" class="act act--main" :disabled="busy || !form.people.length || !form.body.trim()" data-testid="talk-start">{{ t('clientTalks.send') }}</button>
        <button type="button" class="act" :disabled="busy" @click="form = null">{{ t('common.cancel') }}</button></p>
    </form>
    <button v-else-if="mayEdit && topics.length" type="button" class="act" data-testid="talk-new" @click="form = { topic: topics[0].key, people: topics[0].people.map((one) => one.spaceId), body: '' }">+ {{ t('clientTalks.start') }}</button>
    <p v-else-if="loaded && !topics.length && !talks.length" class="quiet">{{ t('clientTalks.first') }}</p>
  </section>
</template>

<script setup>
/** Conversations with this client, each about one thing they already see (AG-78). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import TalkList from '@/components/clientspace/TalkList.vue'
import TalkThread from '@/components/clientspace/TalkThread.vue'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { agencyTalks } from '@/services/clientTalks.service'

const props = defineProps({ clientId: { type: String, required: true }, mayEdit: { type: Boolean, default: false } })
const { t } = useI18n()

const talks = ref([])
const starts = ref([])
const loaded = ref(false)
const opened = ref(null)
const form = ref(null)
const busy = ref(false)
const error = ref('')
const unread = computed(() => talks.value.filter((one) => one.unread).length)

/** One row for a thing, with everybody of the same event who sees it. */
const topics = computed(() => {
  const all = new Map()
  for (const start of starts.value) {
    for (const one of start.topics) {
      const key = [start.about, one.kind, one.itemId].join(':')
      if (!all.has(key)) {
        const name = `${t(`clientTalks.kind.${one.kind}`)}: ${one.title}`
        all.set(key, { ...one, key, label: one.kind === 'PROGRAMME' ? name : `${name} (${start.event})`, people: [] })
      }
      all.get(key).people.push({ spaceId: start.spaceId, name: start.name })
    }
  }
  return [...all.values()]
})
const topic = computed(() => topics.value.find((one) => one.key === form.value.topic) ?? topics.value[0])
const readers = computed(() => [...topic.value.people.filter((one) => form.value.people.includes(one.spaceId)).map((one) => one.name), ...topic.value.team].join(', '))

watch(() => props.clientId, () => {
  talks.value = []
  starts.value = []
  loaded.value = false
  opened.value = null
  form.value = null
  load()
}, { immediate: true })
watch(() => form.value?.topic, (now, before) => { if (now && before) form.value.people = topic.value.people.map((one) => one.spaceId) })

/** An answer for a card that is no longer open is dropped. */
async function run(ask, done) {
  const client = props.clientId
  busy.value = true
  error.value = ''
  try {
    const answer = await ask()
    if (client === props.clientId) await done(answer?.data)
  } catch (failure) {
    if (client === props.clientId) error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function load() {
  return run(() => agencyTalks.of(props.clientId), (data) => {
    talks.value = data?.talks ?? []
    starts.value = data?.starts ?? []
    loaded.value = true
  })
}

const start = () => run(() => agencyTalks.start(props.clientId, { people: form.value.people, kind: topic.value.kind, itemId: topic.value.itemId, body: form.value.body.trim() }), (data) => {
  form.value = null
  talks.value = [data.talk, ...talks.value]
  opened.value = data.talk.id
})

async function remove(talk, person) {
  if (!await confirmDialog(t('clientTalks.confirmRemove', { name: person.name }), { danger: true, confirmLabel: t('clientTalks.remove', { name: person.name }) })) return
  await run(() => agencyTalks.remove(talk.id, person.spaceId), (data) => { talk.people = data.talk.people })
}
</script>

<style scoped>
.client-talks { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; justify-items: start; }
.client-talks h4 { margin: 0; font-size: 16px; }
.client-talks p { margin: 0; overflow-wrap: anywhere; }
.quiet, h4 small { color: var(--ink-3); font-size: 13.5px; font-weight: 400; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
.form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; width: 100%; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.form label { display: grid; gap: 4px; font-size: 14px; }
.form select, .form textarea { width: 100%; min-width: 0; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.form fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.form legend { padding: 0; font-size: 14px; }
.form .tick { display: flex; align-items: center; gap: 10px; min-height: 40px; }
.tick input { flex: none; width: 20px; height: 20px; }
.acts, .people { display: flex; flex-wrap: wrap; gap: 8px; }
.act { display: inline-flex; align-items: center; min-height: 40px; padding: 4px 16px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.act--main { border-color: var(--brand); background: var(--brand); color: var(--on-ivy); }
.act:disabled { opacity: 0.6; cursor: default; }
</style>
