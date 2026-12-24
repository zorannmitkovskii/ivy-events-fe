<template>
  <!-- Runs on a screen at the venue for hours with nobody watching the browser.
       No chrome, no navigation, nothing to click by accident. -->
  <div class="wall">
    <transition-group name="tile" tag="div" class="grid">
      <article v-for="item in onScreen" :key="item.id" class="tile" :class="tileClass(item)">
        <img v-if="isImage(item)" :src="mediaSrc(item)" :alt="item.authorName || ''" />
        <p v-else-if="item.type === 'MUSIC_REQUEST'" class="song">♪ {{ item.text }}</p>
        <p v-else class="message">{{ item.text }}</p>
        <p v-if="item.authorName" class="author">— {{ item.authorName }}</p>
      </article>
    </transition-group>

    <p v-if="!items.length" class="waiting">{{ t('wall.waiting') }}</p>

    <aside v-if="uploadQr" class="upload" data-testid="wall-upload">
      <img :src="uploadQr" :alt="t('wall.scanAlt')" />
      <p>{{ t('wall.scan') }}</p>
    </aside>

    <button v-if="canFullscreen" type="button" class="fullscreen" data-testid="wall-fullscreen" @click="goFullscreen">
      {{ t('wall.fullscreen') }}
    </button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { contributionsService } from '@/services/contributions.service'
import { galleryLinkService, galleryPageUrl } from '@/services/galleryLink.service'
import { publicImageUrl } from '@/utils/publicImage'
import { wallScreen } from '@/utils/wallPages'

/**
 * How often the wall asks for new items.
 *
 * Polling rather than a socket: this screen runs for six hours on venue wifi
 * that drops, and a poll that misses one round recovers by itself. A socket
 * that silently dies leaves a frozen wall nobody notices until the speeches.
 */
const REFRESH_MS = 15_000

/** Long enough to find yourself in a photo. */
const SCREEN_MS = 12_000

const { t } = useI18n()
const route = useRoute()

const items = ref([])
const screen = ref(0)
const uploadQr = ref('')
const fullscreen = ref(false)
let timers = []

const onScreen = computed(() => wallScreen(items.value, screen.value))
const canFullscreen = computed(() => !fullscreen.value && document.fullscreenEnabled)

const eventId = route.query.event || route.params.eventId

onMounted(() => {
  refresh()
  showUploadQr()
  timers = [
    setInterval(refresh, REFRESH_MS),
    setInterval(() => { screen.value += 1 }, SCREEN_MS),
  ]
  document.addEventListener('fullscreenchange', followFullscreen)
})

onBeforeUnmount(() => {
  timers.forEach(clearInterval)
  document.removeEventListener('fullscreenchange', followFullscreen)
})

function followFullscreen() {
  fullscreen.value = !!document.fullscreenElement
}

function goFullscreen() {
  document.documentElement.requestFullscreen().catch(() => {})
}

/** Guests can add to the wall from the gallery link, when the couple allows it. */
async function showUploadQr() {
  if (!eventId) return
  try {
    const response = await contributionsService.publicSettings(eventId)
    if (!(response?.data ?? response)?.showGalleryPhotos) return
    const lang = route.params.lang || 'mk'
    // IVA-4.4: the QR must carry the gallery link's token, or the guest who
    // scans it is refused. The dashboard's "open the wall" puts it in `t`;
    // a wall opened from an older bookmark asks for it when the couple is
    // signed in on this screen.
    const token = (typeof route.query.t === 'string' && route.query.t)
      || await galleryLinkService.resolveToken(eventId)
    const QRCode = await import('qrcode')
    uploadQr.value = await QRCode.toDataURL(galleryPageUrl(eventId, lang, token), { width: 320, margin: 2 })
  } catch {
    // The wall is worth showing without it.
  }
}

async function refresh() {
  if (!eventId) return
  try {
    const response = await contributionsService.wall(eventId)
    const loaded = response?.data ?? response ?? []
    // Something new goes on screen now, not when its turn comes round.
    if (loaded[0]?.id !== items.value[0]?.id) screen.value = 0
    items.value = loaded
  } catch {
    // A dropped request leaves the last good wall on screen. Blanking a
    // projector because one poll failed is the worse outcome by far.
  }
}

function isImage(item) {
  return item.type === 'PHOTO'
}

function mediaSrc(item) {
  return publicImageUrl(item.mediaKey)
}

/** Photos get more room than a one-line song request. */
function tileClass(item) {
  return {
    'tile-media': item.type === 'PHOTO' || item.type === 'VIDEO',
    'tile-song': item.type === 'MUSIC_REQUEST',
  }
}
</script>

<style scoped>
.wall {
  height: 100vh;
  overflow: hidden;
  background: #14110e;
  color: #f7f3ec;
  padding: 24px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-auto-rows: calc((100vh - 64px) / 2);
  gap: 16px;
}

@media (max-width: 900px) {
  .grid { grid-template-columns: repeat(2, 1fr); grid-auto-rows: calc((100vh - 96px) / 4); }
}

.tile {
  min-height: 0;
  background: #1e1a16;
  border-radius: 14px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tile-media { padding: 0; overflow: hidden; }
.tile-media img { width: 100%; flex: 1; min-height: 0; object-fit: cover; display: block; }
.tile-media .author { padding: 10px 16px 14px; }

.message { margin: 0; font-size: 20px; line-height: 1.4; }
.song { margin: 0; font-size: 20px; color: #d8c48a; }
.author { margin: 0; font-size: 14px; color: #a09585; }

.waiting {
  text-align: center;
  padding: 80px 0;
  font-size: 18px;
  color: #6f665c;
}

.upload {
  position: fixed;
  right: 24px;
  bottom: 24px;
  width: 150px;
  padding: 10px;
  border-radius: 14px;
  background: #fff;
  color: #2f2b26;
  text-align: center;
}
.upload img { display: block; width: 100%; }
.upload p { margin: 6px 0 0; font-size: 14px; font-weight: 600; }

.fullscreen {
  position: fixed;
  left: 24px;
  bottom: 24px;
  min-height: 44px;
  padding: 10px 18px;
  border: 0;
  border-radius: 999px;
  background: #f7f3ec;
  color: #2f2b26;
  font: inherit;
  cursor: pointer;
}

/* Enough to notice something new arrived, not enough to distract from a
   speech. */
.tile-enter-active { transition: opacity 600ms ease, transform 600ms ease; }
.tile-enter-from { opacity: 0; transform: translateY(12px); }
</style>
