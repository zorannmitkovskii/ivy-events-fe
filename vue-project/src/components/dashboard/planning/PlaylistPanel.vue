<template>
  <section class="playlist" :aria-label="t('playlist.title')" data-testid="playlist">
    <h2>{{ t('playlist.title') }}</h2>
    <PlanningNotice management />

    <h3>{{ t('playlist.linkTitle') }}</h3>
    <p class="hint">{{ t('playlist.linkNote') }}</p>
    <form class="link" @submit.prevent="saveLink">
      <label :for="linkId">{{ t('playlist.link') }}</label>
      <div>
        <input :id="linkId" v-model="link" class="input" type="url" maxlength="500" placeholder="https://open.spotify.com/playlist/…" data-testid="playlist-link" />
        <button class="btn" type="submit" :disabled="saving">{{ t('common.save') }}</button>
      </div>
    </form>
    <iframe
      v-if="playlist.spotifyId"
      class="player"
      :src="`https://open.spotify.com/embed/playlist/${playlist.spotifyId}`"
      :title="t('playlist.player')"
      loading="lazy"
      allow="encrypted-media; clipboard-write"
    />

    <h3>{{ t('playlist.songs') }}<template v-if="playlist.songs.length"> · {{ playlist.songs.length }}</template></h3>
    <p class="hint">{{ t('playlist.how') }} <a href="https://exportify.net" target="_blank" rel="noopener noreferrer">exportify.net</a></p>
    <label class="btn upload">
      {{ t('playlist.import') }}
      <input type="file" accept=".csv,.txt,text/csv,text/plain" :disabled="saving" data-testid="playlist-file" @change="importFile" />
    </label>
    <p v-if="note" class="hint" role="status">{{ note }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <ol v-if="playlist.songs.length" class="songs">
      <li v-for="(song, i) in playlist.songs" :key="`${song.title}|${song.artist}`">
        <span><b>{{ song.title }}</b><template v-if="song.artist"> · {{ song.artist }}</template></span>
        <button type="button" :aria-label="t('playlist.remove', { song: song.title })" @click="removeSong(i)">×</button>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import { playlistService } from '@/services/planning.service'
import { getErrorMessage } from '@/services/apiError'
import { MAX_SONGS, songsOf } from '@/utils/playlistFile'

const props = defineProps({ eventId: { type: String, default: '' } })
/** How many songs the DJ's export has from here. */
const emit = defineEmits(['songs'])

const MAX_BYTES = 5 * 1024 * 1024

const { t } = useI18n()
const linkId = useId()
const playlist = ref({ spotifyId: null, url: null, songs: [] })
const link = ref('')
const saving = ref(false)
const note = ref('')
const error = ref('')

function show(saved) {
  playlist.value = { spotifyId: saved?.spotifyId ?? null, url: saved?.url ?? null, songs: saved?.songs ?? [] }
  emit('songs', playlist.value.songs.length)
}

async function save(url, songs) {
  saving.value = true
  error.value = ''
  note.value = ''
  try {
    show(await playlistService.save(props.eventId, { url, songs }))
    return true
  } catch (e) {
    error.value = getErrorMessage(e)
    return false
  } finally {
    saving.value = false
  }
}

async function saveLink() {
  const url = link.value.trim()
  if (url && !/open\.spotify\.com\/.*playlist\/|^spotify:playlist:/.test(url)) {
    error.value = t('playlist.badLink')
    return
  }
  if (await save(url || null, playlist.value.songs)) link.value = playlist.value.url || ''
}

/** What the file brings joins what is there; a song already on the list is not repeated. */
async function importFile(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  const found = file.size > MAX_BYTES ? [] : songsOf(await file.text())
  if (!found.length) {
    note.value = ''
    error.value = t('playlist.badFile')
    return
  }
  const keyOf = (song) => `${song.title}|${song.artist || ''}`.toLowerCase()
  const known = new Set(playlist.value.songs.map(keyOf))
  const fresh = found.filter((song) => !known.has(keyOf(song)))
  const all = [...playlist.value.songs, ...fresh].slice(0, MAX_SONGS)
  const added = all.length - playlist.value.songs.length
  if (await save(playlist.value.url, all)) note.value = t('playlist.imported', { n: added })
}

const removeSong = (index) => save(playlist.value.url, playlist.value.songs.filter((_, i) => i !== index))

onMounted(async () => {
  if (!props.eventId) return
  try {
    show(await playlistService.get(props.eventId))
    link.value = playlist.value.url || ''
  } catch (e) {
    error.value = getErrorMessage(e)
  }
})
</script>

<style scoped>
.playlist {padding:16px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
h2 {margin:0 0 12px;font-size:17px}
h3 {margin:20px 0 6px;font-size:16px}
.link label {display:block;margin-bottom:6px;font-size:14px}
.link > div {display:flex;flex-wrap:wrap;gap:8px}
.input {flex:1 1 240px;min-width:0;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font-size:16px}
.btn {display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border:0;border-radius:8px;background:var(--brand);color: var(--on-ivy);font-size:14px;cursor:pointer}
.player {display:block;width:100%;height:352px;margin-top:14px;border:0;border-radius:12px}
.hint {margin:0 0 12px;color:var(--ink-3);font-size:14px}
.hint a {color:var(--ivy);text-decoration:underline}
.upload {position:relative}
.upload input {position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.upload:focus-within {outline:2px solid var(--ivy);outline-offset:2px}
.upload + .hint {margin-top:10px}
.error {margin:10px 0 0;color:var(--error);font-size:14px}
.songs {max-height:380px;margin:14px 0 0;padding:0 0 0 34px;overflow-y:auto;font-size:15px}
.songs li {padding:2px 0;border-bottom:1px solid var(--line)}
.songs li > span {display:inline-block;width:calc(100% - 44px);vertical-align:middle;overflow-wrap:anywhere}
.songs button {width:40px;height:40px;border:0;background:none;color:var(--ink-3);font-size:20px;vertical-align:middle}
</style>
