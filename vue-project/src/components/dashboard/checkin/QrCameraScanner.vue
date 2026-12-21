<template>
  <div class="scanner">
    <button v-if="!active" type="button" class="btn" data-testid="camera-start" @click="start">
      <i class="bi bi-qr-code-scan" aria-hidden="true"></i>
      {{ t('checkin.camera.start') }}
    </button>

    <div v-show="active" class="view">
      <video ref="video" muted playsinline :aria-label="t('checkin.camera.aim')" data-testid="camera-video"></video>
      <p>{{ t('checkin.camera.aim') }}</p>
      <button type="button" class="stop" data-testid="camera-stop" @click="stop">{{ t('checkin.camera.stop') }}</button>
    </div>

    <p v-if="problem" class="bad" role="alert" data-testid="camera-problem">{{ t(`checkin.camera.${problem}`) }}</p>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { createQrReader } from '@/utils/qrReader'

/** Reads one code with the phone's camera, then stops until asked again. */
const emit = defineEmits(['scan'])

/** Fast enough to feel instant, slow enough not to drain a phone at the door. */
const READ_EVERY_MS = 200

const { t } = useI18n()

const video = ref(null)
const active = ref(false)
const problem = ref('')

let stream = null
let timer = null

async function start() {
  problem.value = ''
  if (!navigator.mediaDevices?.getUserMedia) {
    problem.value = 'unsupported'
    return
  }
  active.value = true
  try {
    const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    // Stopped or left while the browser was still asking for permission.
    if (!active.value) {
      opened.getTracks().forEach((track) => track.stop())
      return
    }
    stream = opened
    video.value.srcObject = stream
    await video.value.play()
    readNext(await createQrReader())
  } catch (e) {
    stop()
    problem.value = e?.name === 'NotAllowedError' ? 'denied' : 'failed'
  }
}

function readNext(read) {
  timer = setTimeout(async () => {
    if (!active.value) return
    // A frame that cannot be read is an ordinary frame; the next one may be.
    const code = video.value?.videoWidth ? await read(video.value).catch(() => '') : ''
    if (!active.value) return
    if (!code) {
      readNext(read)
      return
    }
    stop()
    navigator.vibrate?.(80)
    emit('scan', code)
  }, READ_EVERY_MS)
}

function stop() {
  active.value = false
  clearTimeout(timer)
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
}

onBeforeUnmount(stop)
</script>

<style scoped>
.scanner { margin-bottom: 14px; }
.btn, .stop {
  min-height: 48px;
  padding: 12px 20px;
  border: 0;
  border-radius: 10px;
  background: var(--dash-charcoal, #2f2b26);
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.view { display: grid; gap: 10px; justify-items: start; }
.view p { margin: 0; }
video { width: 100%; max-width: 420px; aspect-ratio: 1; object-fit: cover; border-radius: 14px; background: #000; }
.bad { margin: 10px 0 0; color: var(--danger, #b3261e); }
</style>
