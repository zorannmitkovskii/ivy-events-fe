<template>
  <div class="dash-page">
    <PageHeader :title="t('moodboard.title')" :subtitle="t('moodboard.subtitle')" />
    <PlanningNotice management />

    <section class="card add">
      <label class="btn btn-primary upload" :class="{ busy: uploading }">
        {{ uploading ? t('moodboard.uploading') : t('moodboard.addPictures') }}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple :disabled="uploading" data-testid="moodboard-file" @change="upload" />
      </label>
      <form class="colour" @submit.prevent="add({ colour })">
        <input v-model="colour" type="color" :aria-label="t('moodboard.colour')" />
        <button class="btn btn-ghost" type="submit" data-testid="moodboard-colour">{{ t('moodboard.addColour') }}</button>
      </form>
      <form class="words" @submit.prevent="addWords">
        <input v-model="words" class="input" maxlength="500" :placeholder="t('moodboard.wordsPh')" :aria-label="t('moodboard.wordsPh')" data-testid="moodboard-words" />
        <button class="btn btn-ghost" type="submit">{{ t('moodboard.addWords') }}</button>
      </form>
    </section>

    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <ul v-if="items.length" class="board">
      <li v-for="item in items" :key="item.id" data-testid="moodboard-item">
        <img v-if="item.imageUrl" :src="item.imageUrl" :alt="item.note || ''" loading="lazy" />
        <div v-if="item.colour" class="swatch" :style="{ background: item.colour }" />
        <div class="body">
          <span v-if="item.colour" class="code">{{ item.colour }}</span>
          <a v-if="item.link" :href="item.link" target="_blank" rel="noopener noreferrer">{{ hostOf(item.link) }} ↗</a>
          <textarea
            class="note"
            rows="2"
            maxlength="500"
            :value="item.note || ''"
            :placeholder="t('moodboard.notePh')"
            :aria-label="t('moodboard.notePh')"
            @change="saveNote(item, $event)"
          />
          <button class="remove" type="button" @click="remove(item)">{{ t('common.delete') }}</button>
        </div>
      </li>
    </ul>
    <EmptyState v-else-if="loaded" :title="t('moodboard.empty')" :body="t('moodboard.emptyBody')" />
    <MoodboardCollections v-if="items.length" :event-id="String(eventId)" :items="items" />
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MoodboardCollections from '@/components/dashboard/MoodboardCollections.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import { moodboardService } from '@/services/planning.service'
import { getErrorMessage } from '@/services/apiError'
import { useAuthUser } from '@/composables/useAuthUser'
import { useToast } from '@/composables/useToast'
import { confirmDialog } from '@/composables/useConfirm'

const MAX_BYTES = 15 * 1024 * 1024
const LINK = /^https?:\/\/\S+$/

const { t } = useI18n()
const toast = useToast()
const { eventId } = useAuthUser()

const items = ref([])
const loaded = ref(false)
const error = ref('')
const uploading = ref(false)
const colour = ref('#a3b18a')
const words = ref('')

const hostOf = (link) => {
  try { return new URL(link).hostname.replace(/^www\./, '') } catch { return link }
}

async function load() {
  if (!eventId.value) return
  try {
    items.value = (await moodboardService.list(eventId.value)) ?? []
    loaded.value = true
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

async function add(item) {
  try {
    items.value.unshift(await moodboardService.add(eventId.value, item))
    return true
  } catch (e) {
    toast.apiError(e)
    return false
  }
}

/** One field for both: an address becomes a link, anything else a note. */
async function addWords() {
  const text = words.value.trim()
  if (text && await add(LINK.test(text) ? { link: text } : { note: text })) words.value = ''
}

/** One after another, so a refusal stops the rest. */
async function upload(event) {
  const files = [...event.target.files]
  event.target.value = ''
  uploading.value = true
  try {
    for (const file of files) {
      if (file.size > MAX_BYTES) toast.error(t('moodboard.tooLarge', { name: file.name }))
      else items.value.unshift(await moodboardService.addImage(eventId.value, file))
    }
  } catch (e) {
    toast.apiError(e)
  } finally {
    uploading.value = false
  }
}

async function saveNote(item, event) {
  const field = event.target
  try {
    const saved = await moodboardService.change(eventId.value, item.id, { colour: item.colour, link: item.link, note: field.value })
    item.note = saved.note
  } catch (e) {
    field.value = item.note || ''
    toast.apiError(e)
  }
}

async function remove(item) {
  if (!(await confirmDialog(t('moodboard.confirmDelete'), { danger: true }))) return
  try {
    await moodboardService.remove(eventId.value, item.id)
    items.value = items.value.filter((each) => each.id !== item.id)
  } catch (e) {
    toast.apiError(e)
  }
}

onMounted(load)
</script>

<style scoped>
.add {display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:20px}
.upload {position:relative;cursor:pointer}
.upload input {position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.upload:focus-within {outline:2px solid var(--ivy);outline-offset:2px}
.upload.busy {opacity:.7}
.colour,.words {display:flex;align-items:center;gap:8px}
.colour input {width:46px;height:44px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
.words {flex:1 1 300px;min-width:0}
.words .input {flex:1;min-width:0;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font-size:16px}
.board {columns:4 220px;column-gap:16px;margin:0;padding:0;list-style:none}
.board li {margin-bottom:16px;overflow:hidden;border:1px solid var(--line);border-radius:14px;background:var(--card);break-inside:avoid}
.board img {display:block;width:100%;height:auto}
.swatch {height:120px}
.body {display:grid;gap:6px;padding:10px 12px}
.body a {color:var(--ivy);font-size:15px;overflow-wrap:anywhere}
.code {color:var(--ink-3);font-size:14px}
.note {width:100%;padding:6px 8px;border:1px solid transparent;border-radius:8px;background:none;color:var(--ink);font:inherit;font-size:16px;resize:vertical}
.note:hover,.note:focus {border-color:var(--line)}
.remove {justify-self:end;min-height:36px;padding:0 6px;border:0;background:none;color:var(--error);font-size:14px}
.err {color:var(--error)}
@media (max-width:560px) {.board {columns:2 140px;column-gap:10px}.board li {margin-bottom:10px}.words {flex-basis:100%}}
</style>
