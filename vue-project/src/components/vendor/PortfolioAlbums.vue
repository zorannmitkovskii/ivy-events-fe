<template>
  <section v-if="items.length" class="albums" data-testid="portfolio-albums">
    <h2>{{ t('micrositeAlbums.title') }}</h2>
    <p class="muted">{{ t('micrositeAlbums.hint') }}</p>
    <form v-if="albums" @submit.prevent="save">
      <fieldset v-for="(album, index) in albums" :key="album.key" :disabled="locked || busy">
        <legend>{{ album.title || t('micrositeAlbums.new') }}</legend>
        <div class="albums__head">
          <label>{{ t('micrositeAlbums.name') }}<input v-model="album.title" maxlength="80" required data-testid="album-title" /></label>
          <button type="button" class="tool" :disabled="index === 0" :aria-label="t('vendorWork.portfolio.moveEarlier', { title: album.title })" @click="move(index)">↑</button>
          <button type="button" class="tool" @click="albums.splice(index, 1)">{{ t('micrositeAlbums.remove') }}</button>
        </div>
        <div class="albums__items">
          <label v-for="item in items" :key="item.id" :class="{ on: holds(album, item) }">
            <input type="checkbox" :checked="holds(album, item)" @change="toggle(album, item)" />
            <img v-if="item.kind === 'IMAGE'" :src="item.thumbnailUrl || item.url" alt="" loading="lazy" />
            <span>{{ item.title || t(`vendorPortal.mediaKind.${item.kind}`) }}</span>
          </label>
        </div>
        <p v-if="!album.mediaIds.length" class="muted">{{ t('micrositeAlbums.empty') }}</p>
      </fieldset>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-else-if="saved" class="muted" role="status">{{ t('readyMessage.saved') }}</p>
      <div v-if="!locked" class="albums__foot">
        <button type="button" class="tool" :disabled="albums.length >= MOST" @click="albums.push({ key: nextKey++, id: null, title: '', mediaIds: [] })">{{ t('micrositeAlbums.add') }}</button>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !changed">{{ t('common.save') }}</button>
      </div>
    </form>
    <p v-else-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** Albums by theme over the portfolio that is already there; nothing is added to it from here (VD-68). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'

const MOST = 12
const props = defineProps({ items: { type: Array, required: true }, locked: { type: Boolean, default: false } })

const { t } = useI18n()
const albums = ref(null)
const stored = ref('')
const busy = ref(false)
const saved = ref(false)
const error = ref('')
let nextKey = 1

/** What was deleted from the portfolio meanwhile is not sent back. */
const payload = computed(() => (albums.value ?? []).map(({ id, title, mediaIds }) => ({
  id, title: title.trim(), mediaIds: mediaIds.filter((one) => props.items.some((item) => item.id === one)),
})))
const changed = computed(() => JSON.stringify(payload.value) !== stored.value)
const holds = (album, item) => album.mediaIds.includes(item.id)

function show(rows) {
  albums.value = rows.map((row) => ({ ...row, key: nextKey++ }))
  stored.value = JSON.stringify(payload.value)
}

/** A work is in one album: ticking it here takes it out of the other. */
function toggle(album, item) {
  const was = holds(album, item)
  for (const one of albums.value) one.mediaIds = one.mediaIds.filter((id) => id !== item.id)
  if (!was) album.mediaIds.push(item.id)
  saved.value = false
}

function move(index) {
  const [album] = albums.value.splice(index, 1)
  albums.value.splice(index - 1, 0, album)
}

async function run(what) {
  busy.value = true
  error.value = ''
  try {
    show(unwrap(await what()) ?? [])
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
async function save() {
  saved.value = await run(() => vendorWorkspaceService.saveAlbums(payload.value))
}
onMounted(() => run(() => vendorWorkspaceService.albums()))
</script>

<style scoped>
.albums { margin-top: 32px; padding-top: 20px; border-top: 1px solid var(--line); }
.albums h2 { margin: 0 0 4px; font-size: 18px; }
.albums fieldset { margin: 16px 0 0; padding: 14px; border: 1px solid var(--line); border-radius: 10px; }
.albums legend { padding: 0 6px; font-weight: 600; }
.albums__head { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
.albums__head label { display: grid; flex: 1 1 220px; gap: 4px; color: var(--ink-2); font-size: 13px; }
.albums__head input { min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.albums__items { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; margin-top: 12px; }
.albums__items label { position: relative; display: grid; align-content: start; gap: 4px; min-height: 64px; padding: 6px; border: 1px solid var(--line); border-radius: 8px; font-size: 12px; cursor: pointer; }
.albums__items label.on { border-color: var(--ivy); box-shadow: inset 0 0 0 1px var(--ivy); }
.albums__items input { position: absolute; top: 10px; left: 10px; width: 18px; height: 18px; }
.albums__items img { width: 100%; aspect-ratio: 1; border-radius: 5px; object-fit: cover; }
.albums__items label > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.albums__items input + span { padding: 2px 0 0 26px; }
.albums__foot { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
.tool { min-height: 44px; min-width: 44px; padding: 0 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; cursor: pointer; }
.tool:disabled { opacity: 0.45; cursor: default; }
.muted { margin: 6px 0 0; color: var(--ink-3); font-size: 13px; }
.error { color: var(--rose-ink); }
</style>
