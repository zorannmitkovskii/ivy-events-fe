<template>
  <div>
    <p v-if="!loaded && !error" class="state">{{ t('directory.loading') }}</p>
    <p v-else-if="loaded && !items.length" ref="empty" class="state">{{ t('vendorDraft.admin.empty') }}</p>
    <ul ref="list" class="changes">
      <li v-for="one in items" :key="one.vendorId" data-testid="vendor-change">
        <h2>{{ one.name }} <small>{{ t('vendorDecisions.version', { n: one.version }) }}</small></h2>
        <dl>
          <div v-for="change in one.changes" :key="change.field">
            <dt>{{ label(change.field) }}</dt>
            <dd class="before"><span>{{ t('vendorDraft.admin.before') }}</span>{{ words(change.field, change.before) }}</dd>
            <dd><span>{{ t('vendorDraft.admin.after') }}</span>{{ words(change.field, change.after) }}</dd>
          </div>
        </dl>
        <ul v-if="one.media?.length" class="photos">
          <li v-for="item in one.media" :key="item.id">
            <a :href="item.url" target="_blank" rel="noopener">
              <img v-if="item.kind === 'IMAGE'" :src="item.thumbnailUrl || item.url" :alt="item.alt || item.title || one.name" loading="lazy" />
              <template v-else>{{ item.title || item.url }}</template>
            </a>
          </li>
        </ul>
        <label class="note"><span>{{ t('vendorQueue.reason') }}</span><textarea v-model.trim="notes[one.vendorId]" rows="2" maxlength="500"></textarea></label>
        <p v-if="noteMissing === one.vendorId" class="error" role="alert">{{ t('vendorQueue.noteRequired') }}</p>
        <div class="tools">
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="decide(one, true)">{{ t('vendorDraft.admin.approve') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="decide(one, false)">{{ t('vendorQueue.requestChanges') }}</button>
        </div>
      </li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** Changes to profiles that are already public: what it says now, what it would say (VD-10). */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import { getErrorMessage } from '@/services/apiError'
import { focusNext } from '@/utils/focusNext'

const emit = defineEmits(['count'])
const { t, te } = useI18n()

const items = ref([])
const list = ref(null)
const empty = ref(null)
const loaded = ref(false)
const busy = ref(false)
const error = ref('')
const noteMissing = ref('')
const notes = reactive({})

onMounted(load)

async function load() {
  try {
    const answer = await vendorApplicationService.drafts()
    items.value = answer?.data?.data ?? answer?.data ?? []
    loaded.value = true
    emit('count', items.value.length)
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

const label = (field) => [`vendorWork.profile.${field}`, `vendor.field.${field}`].filter((key) => te(key)).map((key) => t(key))[0]
  ?? ({ faq: t('vendorWork.profile.tab.faq'), instagramUrl: 'Instagram' }[field] ?? field)

function words(field, value) {
  if (!value) return '—'
  if (field !== 'faq') return value
  try {
    return JSON.parse(value).map((one) => `${one.question}\n${one.answer}`).join('\n\n')
  } catch {
    return value
  }
}

async function decide(one, approve) {
  error.value = ''
  noteMissing.value = ''
  if (!approve && !notes[one.vendorId]) {
    noteMissing.value = one.vendorId
    return
  }
  const at = items.value.indexOf(one)
  busy.value = true
  try {
    await vendorApplicationService.decideDraft(one.vendorId, { version: one.version, approve, note: approve ? null : notes[one.vendorId] })
    delete notes[one.vendorId]
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
  await load()
  if (!error.value) await focusNext(() => list.value?.querySelectorAll('h2'), at, () => empty.value)
}
</script>

<style scoped>
.changes, .photos { list-style: none; margin: 0; padding: 0; }
.changes > li { margin-bottom: 16px; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
h2 { margin: 0 0 10px; font-size: 18px; }
h2 small { font-size: 13px; font-weight: 400; color: var(--ink-3); }
dl { margin: 0; }
dl > div { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 16px; padding: 10px 0; border-top: 1px solid var(--line); }
dt { grid-column: 1 / -1; font-size: 13px; font-weight: 600; }
dd { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
dd span { display: block; font-size: 12px; color: var(--ink-3); }
.before { color: var(--ink-3); }
.photos { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
.photos img { width: 120px; height: 90px; border-radius: 8px; object-fit: cover; }
.note span { display: block; margin: 10px 0 4px; font-size: 13px; }
.note textarea { box-sizing: border-box; width: 100%; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.error { color: var(--rose-ink); }
.state { color: var(--ink-3); }
@media (max-width: 640px) { dl > div { grid-template-columns: 1fr; } }
</style>
