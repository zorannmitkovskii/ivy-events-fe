<template>
  <Teleport to="body">
    <div class="pcd-overlay" @mousedown.self="emit('close')">
      <div
        ref="dialogRef"
        class="pcd"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        data-testid="print-card-dialog"
      >
        <header class="pcd-header">
          <h2 :id="titleId" class="pcd-title">{{ t(`printCard.${kindKey}.dialog`) }}</h2>
          <button ref="closeRef" type="button" class="pcd-close" :aria-label="t('printCard.close')" @click="emit('close')">
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </header>

        <div class="pcd-body">
          <div class="pcd-stage" :aria-busy="drawing ? 'true' : 'false'">
            <img v-if="picture" :src="picture" :alt="t('printCard.previewAlt')" class="pcd-picture" :class="{ 'is-old': drawing }" data-testid="print-card-preview" />
            <p v-if="drawing && !picture" class="pcd-note" role="status">{{ t('printCard.drawing') }}</p>
            <div v-if="previewError && !drawing" class="pcd-error" role="alert" data-testid="print-card-preview-error">
              <p>{{ previewError }}</p>
              <button type="button" class="pcd-retry" @click="draw">{{ t('printCard.retry') }}</button>
            </div>
          </div>

          <form class="pcd-form" @submit.prevent="download">
            <fieldset v-for="group in groups" :key="group.field" class="pcd-group">
              <legend>{{ t(`printCard.${group.field}.label`) }}</legend>
              <div class="pcd-options" :class="`pcd-options--${group.field}`">
                <label v-for="value in group.values" :key="value" class="pcd-option" :class="{ on: card[group.field] === value }">
                  <input v-model="card[group.field]" type="radio" :name="`${titleId}-${group.field}`" :value="value" />
                  <span>{{ t(`printCard.${group.field}.${value}`) }}</span>
                </label>
              </div>
            </fieldset>

            <label class="pcd-field">
              <span>{{ t('printCard.title') }}</span>
              <input v-model="card.title" type="text" maxlength="60" :placeholder="usual('title')" data-testid="print-card-title" />
            </label>
            <label class="pcd-field">
              <span>{{ t('printCard.line') }}</span>
              <input v-model="card.line" type="text" maxlength="100" :placeholder="usual('line')" />
            </label>

            <p v-if="downloadError" class="pcd-error-text" role="alert" data-testid="print-card-error">{{ downloadError }}</p>
            <ButtonMain type="submit" variant="main" :loading="downloading" data-testid="print-card-download">
              {{ t('printCard.download') }}
            </ButtonMain>
            <p class="pcd-tip">{{ t('printCard.tip') }}</p>
          </form>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { printCardService } from '@/services/printCard.service'
import { trackClick } from '@/composables/useSiteAnalytics'

/**
 * TD-17 — the card with the QR code, picked, seen and downloaded. The picture
 * is the PDF's own first page, so what is seen here is what gets printed.
 * Nothing is remembered: closing the dialog forgets the choice.
 */
const props = defineProps({
  eventId: { type: String, required: true },
  /** GALLERY or TABLE_LOOKUP. */
  kind: { type: String, required: true },
})
const emit = defineEmits(['close'])
const { t, locale } = useI18n()

const LANGS = ['mk', 'sq', 'en']
const WAIT_MS = 500
const groups = [
  { field: 'style', values: ['LIGHT', 'DARK', 'FLORAL'] },
  { field: 'size', values: ['A6X4', 'A5_TENT', 'A4'] },
  { field: 'lang', values: LANGS },
]

const titleId = useId()
const kindKey = computed(() => (props.kind === 'GALLERY' ? 'gallery' : 'table'))
const card = reactive({
  style: 'LIGHT',
  size: 'A6X4',
  lang: LANGS.includes(locale.value) ? locale.value : 'mk',
  title: '',
  line: '',
})
const payload = () => ({ ...card, kind: props.kind, title: card.title.trim(), line: card.line.trim() })
/** The words the server prints when a field is left empty, in the card's language. */
const usual = (field) => t(`printCard.${kindKey.value}.${field}`, {}, { locale: card.lang })

const picture = ref('')
const drawing = ref(false)
const previewError = ref('')
const downloading = ref(false)
const downloadError = ref('')
let timer = null
let running = null

// The body of a failed blob call is a blob too, so only the status speaks.
function reason(e) {
  const status = e?.status ?? e?.response?.status
  if (status === 403) return t('printCard.errors.refused')
  if (status === 429) return t('printCard.errors.tooMany')
  return t('printCard.errors.failed')
}

async function draw() {
  running?.abort()
  const mine = new AbortController()
  running = mine
  drawing.value = true
  previewError.value = ''
  try {
    const res = await printCardService.preview(props.eventId, payload(), mine.signal)
    if (mine.signal.aborted) return
    const next = URL.createObjectURL(res?.data ?? res)
    if (picture.value) URL.revokeObjectURL(picture.value)
    picture.value = next
  } catch (e) {
    if (mine.signal.aborted) return
    previewError.value = reason(e)
  } finally {
    if (running === mine) drawing.value = false
  }
}

async function download() {
  if (downloading.value) return
  downloading.value = true
  downloadError.value = ''
  const chosen = payload()
  try {
    const res = await printCardService.pdf(props.eventId, chosen)
    const url = URL.createObjectURL(res?.data ?? res)
    const link = document.createElement('a')
    link.href = url
    link.download = `ivy-qr-${kindKey.value}-${chosen.size.toLowerCase()}.pdf`
    link.click()
    // Not at once: some browsers start reading it after the click returns.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    trackClick(`print_card_downloaded:${chosen.kind}:${chosen.style}:${chosen.size}`)
  } catch (e) {
    downloadError.value = reason(e)
  } finally {
    downloading.value = false
  }
}

watch(card, () => {
  clearTimeout(timer)
  timer = setTimeout(draw, WAIT_MS)
})

// ── the dialog ─────────────────────────────────────────────────────────────

const dialogRef = ref(null)
const closeRef = ref(null)
let returnFocusTo = null

// On the document: the download button is disabled while it works, and a
// disabled button drops the focus out of the dialog.
function onKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
    return
  }
  if (e.key !== 'Tab') return
  const items = [...dialogRef.value.querySelectorAll('button:not([disabled]), input')]
  const first = items[0]
  const last = items[items.length - 1]
  if (!dialogRef.value.contains(document.activeElement)) {
    e.preventDefault()
    first.focus()
  } else if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

onMounted(() => {
  returnFocusTo = document.activeElement
  document.body.style.overflow = 'hidden'
  document.addEventListener('keydown', onKeydown)
  closeRef.value?.focus()
  draw()
})

onBeforeUnmount(() => {
  clearTimeout(timer)
  running?.abort()
  if (picture.value) URL.revokeObjectURL(picture.value)
  document.body.style.overflow = ''
  document.removeEventListener('keydown', onKeydown)
  if (returnFocusTo?.isConnected) returnFocusTo.focus()
})
</script>

<style scoped>
.pcd-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(16, 24, 40, 0.55);
}

.pcd {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 920px;
  max-height: 100%;
  overflow: hidden;
  background: #fff;
  border-radius: 16px;
  color: var(--dash-charcoal, #101828);
}

.pcd-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--dash-cream-border, #e7e2d9);
}

.pcd-title { flex: 1; margin: 0; font-size: 18px; font-weight: 700; }

.pcd-close {
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.pcd-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  min-height: 0;
  overflow: auto;
}

.pcd-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 300px;
  padding: 20px;
  background: var(--dash-cream, #f3f1ec);
}

.pcd-picture {
  max-width: 100%;
  max-height: 68vh;
  box-shadow: 0 6px 24px rgba(16, 24, 40, 0.18);
}
.pcd-picture.is-old { opacity: 0.5; }

.pcd-note { margin: 0; color: var(--dash-muted, #667085); }

.pcd-error {
  position: absolute;
  inset: auto 20px 20px;
  padding: 12px 16px;
  border-radius: 10px;
  background: #fff;
  color: #b42318;
  text-align: center;
}
.pcd-error p { margin: 0 0 8px; }

.pcd-retry {
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid currentColor;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.pcd-form { display: flex; flex-direction: column; gap: 14px; padding: 20px; }

.pcd-group { min-width: 0; margin: 0; padding: 0; border: 0; }
.pcd-group legend, .pcd-field span { margin-bottom: 6px; padding: 0; font-size: 13px; font-weight: 600; }

.pcd-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.pcd-options--size { grid-template-columns: minmax(0, 1fr); }

.pcd-option {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 6px 10px;
  border: 1px solid var(--dash-cream-border, #d9d3c7);
  border-radius: 10px;
  font-size: 14px;
  text-align: center;
  cursor: pointer;
}
.pcd-options--size .pcd-option { justify-content: flex-start; text-align: left; }
.pcd-option.on { border-color: var(--dash-charcoal, #2f3e36); box-shadow: inset 0 0 0 1px var(--dash-charcoal, #2f3e36); font-weight: 600; }
.pcd-option input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
.pcd-option:focus-within { outline: 2px solid var(--dash-charcoal, #2f3e36); outline-offset: 2px; }

.pcd-field { display: flex; flex-direction: column; }
.pcd-field input {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--dash-cream-border, #d9d3c7);
  border-radius: 10px;
  background: #fff;
  color: inherit;
  font: inherit;
  font-size: 16px;
}

.pcd-error-text { margin: 0; color: #b42318; font-size: 14px; }
.pcd-tip { margin: 0; color: var(--dash-muted, #667085); font-size: 13px; }

@media (max-width: 760px) {
  .pcd-overlay { padding: 0; align-items: stretch; }
  .pcd { border-radius: 0; }
  /* Not a grid here: its rows shrank to the screen and the picture lay over the form. */
  .pcd-body { display: block; }
  .pcd-stage { min-height: 200px; padding: 12px; }
  .pcd-picture { max-height: 38vh; }
}
</style>
