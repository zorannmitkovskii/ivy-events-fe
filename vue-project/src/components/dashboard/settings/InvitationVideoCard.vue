<template>
  <section v-if="state?.available" class="video-card" :aria-label="t('invitationVideo.title')" data-testid="invitation-video">
    <h3 class="video-card-title">{{ t('invitationVideo.title') }}</h3>
    <p class="video-card-text">{{ t('invitationVideo.desc') }}</p>

    <p v-if="!state.supported" class="video-card-note" data-testid="video-unsupported">{{ t('invitationVideo.unsupported') }}</p>

    <template v-else>
      <div v-if="state.ready" class="video-card-ready" data-testid="video-ready">
        <p v-if="state.ready.stale" class="video-card-note" data-testid="video-stale">{{ t('invitationVideo.stale') }}</p>
        <video v-if="fileUrl" :src="fileUrl" class="video-card-film" controls playsinline :autoplay="watching" data-testid="video-preview"></video>
        <div class="video-card-actions">
          <button v-if="!fileUrl" type="button" class="video-btn" :disabled="fetching" data-testid="video-watch" @click="watchIt">
            <i class="bi bi-play-circle" aria-hidden="true"></i> {{ t('invitationVideo.watch') }}
          </button>
          <button type="button" class="video-btn video-btn--main" :disabled="fetching" data-testid="video-download" @click="download">
            <i class="bi bi-download" aria-hidden="true"></i> {{ t('invitationVideo.download') }}
          </button>
        </div>
        <p class="video-card-small">{{ t('invitationVideo.until', { date: untilDate }) }}</p>
      </div>

      <p v-if="inProgress" class="video-card-progress" role="status" data-testid="video-progress">
        <span class="video-card-spinner" aria-hidden="true"></span>
        <span>{{ progressText }}</span>
      </p>

      <template v-else>
        <p v-if="failed" class="video-card-note is-error" role="status" data-testid="video-failed">{{ t('invitationVideo.failed') }}</p>
        <form v-if="state.remaining > 0" class="video-card-form" @submit.prevent="make">
          <label class="video-card-label" for="video-music">{{ t('invitationVideo.music') }}</label>
          <select id="video-music" v-model="music" class="video-card-select" data-testid="video-music">
            <option v-for="track in tracks" :key="track.id" :value="track.id">{{ track.name }}</option>
            <option value="">{{ t('music.none') }}</option>
          </select>
          <button type="submit" class="video-btn" :class="{ 'video-btn--main': !state.ready }" :disabled="asking" data-testid="video-make">
            {{ state.ready ? t('invitationVideo.makeNew') : t('invitationVideo.make') }}
          </button>
          <p v-if="state.ready" class="video-card-small">{{ t('invitationVideo.replaces') }}</p>
        </form>
        <p class="video-card-small" data-testid="video-remaining">
          {{ state.remaining > 0 ? t('invitationVideo.remaining', { n: state.remaining }) : t('invitationVideo.noneLeft') }}
        </p>
      </template>
    </template>

    <p v-if="error" class="video-card-note is-error" role="alert" data-testid="video-error">{{ error }}</p>
  </section>
</template>

<script setup>
/** TD-20: a short video of the published invitation, made on the server and downloaded here. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { trackById } from '@/config/musicTracks.js'
import { invitationVideoService } from '@/services/invitationVideo.service'
import { getErrorMessage } from '@/services/apiError'
import { formatLocalDate } from '@/utils/localeDate'
import { dateLocaleOf } from '@/utils/date.js'

const props = defineProps({
  eventId: { type: String, required: true },
  /** The invitation's own song: chosen at first, when a video may have it. */
  song: { type: String, default: '' },
})
const { t, te, locale } = useI18n()

// As the server's list: songs that need no author named in the video.
const VIDEO_TRACKS = ['canon-in-d', 'air', 'romance-anonimo']
const POLL_MS = 15000

const tracks = VIDEO_TRACKS.map(trackById).filter(Boolean)
const music = ref(VIDEO_TRACKS.includes(props.song) ? props.song : VIDEO_TRACKS[0])
const state = ref(null)
const asking = ref(false)
const fetching = ref(false)
const error = ref('')
const fileUrl = ref('')
// Downloading must not start the music.
const watching = ref(false)
let timer = 0
let gone = false

const inProgress = computed(() => ['QUEUED', 'RUNNING'].includes(state.value?.current?.status))
const failed = computed(() => state.value?.current?.status === 'FAILED')
const untilDate = computed(() => {
  const until = state.value?.ready?.expiresAt
  return until ? formatLocalDate(new Date(until), dateLocaleOf(locale.value), { day: 'numeric', month: 'long' }) : ''
})
const progressText = computed(() => {
  const { night, ahead } = state.value.current
  if (night) return t('invitationVideo.night')
  return ahead > 0 ? t('invitationVideo.queued', { n: ahead }) : t('invitationVideo.making')
})

function show(next) {
  if (gone || !next) return
  // Another video than the one on screen.
  if (next.ready?.id !== state.value?.ready?.id) forgetFile()
  state.value = next
  clearTimeout(timer)
  if (inProgress.value) timer = setTimeout(refresh, POLL_MS)
}

async function refresh() {
  try {
    show(await invitationVideoService.get(props.eventId))
  } catch {
    // The page is about the links; at first there is just no card. Later it is asked again.
    if (!gone && inProgress.value) timer = setTimeout(refresh, POLL_MS)
  }
}

function errorText(e) {
  const key = `invitationVideo.errors.${e?.errorCode}`
  return e?.errorCode && te(key) ? t(key) : getErrorMessage(e)
}

async function make() {
  if (asking.value) return
  asking.value = true
  error.value = ''
  try {
    show(await invitationVideoService.make(props.eventId, music.value || null))
  } catch (e) {
    error.value = errorText(e)
    refresh()
  } finally {
    asking.value = false
  }
}

async function loadFile() {
  if (fileUrl.value || fetching.value) return
  fetching.value = true
  error.value = ''
  try {
    const blob = await invitationVideoService.file(props.eventId)
    if (!gone) fileUrl.value = URL.createObjectURL(new Blob([blob], { type: 'video/mp4' }))
  } catch {
    error.value = t('invitationVideo.fileFailed')
    refresh()
  } finally {
    fetching.value = false
  }
}

function watchIt() {
  watching.value = true
  return loadFile()
}

async function download() {
  await loadFile()
  if (!fileUrl.value) return
  const link = document.createElement('a')
  link.href = fileUrl.value
  link.download = 'pokana.mp4'
  link.click()
}

function forgetFile() {
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  fileUrl.value = ''
  watching.value = false
}

onMounted(refresh)
onBeforeUnmount(() => {
  gone = true
  clearTimeout(timer)
  forgetFile()
})
</script>

<style scoped>
.video-card {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  box-shadow: var(--dash-shadow-sm);
  border: 1px solid var(--dash-cream-border);
  padding: 24px;
}
.video-card p { margin: 0; }
.video-card-title { font-size: 16px; font-weight: 700; color: var(--dash-charcoal); margin: 0 0 4px; }
.video-card .video-card-text { font-size: 13px; color: var(--dash-muted); margin-bottom: 16px; }
.video-card-ready, .video-card-form { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; margin-bottom: 16px; }
.video-card-film { width: 100%; max-width: 240px; aspect-ratio: 9 / 16; border-radius: 12px; background: #000; }
.video-card-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.video-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid var(--dash-charcoal);
  border-radius: 10px;
  background: transparent;
  color: var(--dash-charcoal);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.video-btn--main { background: var(--dash-charcoal); color: var(--dash-cream-card); }
.video-btn:disabled { opacity: 0.6; cursor: progress; }
.video-card-label { font-size: 13px; font-weight: 600; color: var(--dash-charcoal); }
.video-card-select {
  width: 100%;
  max-width: 320px;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--dash-cream-border);
  border-radius: 10px;
  background: var(--dash-cream);
  color: var(--dash-ink);
  font: inherit;
  font-size: 14px;
}
.video-card-small { font-size: 13px; color: var(--dash-muted); }
.video-card-note { font-size: 14px; color: var(--dash-charcoal); }
.video-card-note.is-error { color: #b71c1c; }
.video-card-form + .video-card-small { margin-top: -6px; }
.video-card .is-error { margin-bottom: 12px; }
.video-card-progress { display: flex; align-items: center; gap: 12px; font-size: 14px; color: var(--dash-charcoal); }
.video-card-spinner {
  flex: none;
  width: 20px;
  height: 20px;
  border: 2px solid var(--dash-cream-border);
  border-top-color: var(--dash-charcoal);
  border-radius: 50%;
  animation: video-card-spin 0.9s linear infinite;
}
@keyframes video-card-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .video-card-spinner { animation: none; } }
</style>
