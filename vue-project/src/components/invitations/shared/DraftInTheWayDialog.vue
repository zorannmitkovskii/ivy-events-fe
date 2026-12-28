<template>
  <Teleport to="body">
    <div class="diw-overlay" @mousedown.self="emit('cancel')">
      <div
        ref="box"
        class="diw"
        role="alertdialog"
        aria-modal="true"
        :aria-labelledby="`${uid}-title`"
        :aria-describedby="`${uid}-body`"
        data-testid="draft-in-the-way"
        @keydown="onKeydown"
      >
        <h2 :id="`${uid}-title`">{{ t('editSection.demoEdit.draft.title') }}</h2>
        <div :id="`${uid}-body`">
          <p class="diw__saved" data-testid="draft-summary">
            <strong v-if="draft.name">{{ draft.name }}</strong>
            <span v-if="draft.date">{{ formatCalendarDate(draft.date, locale) }}</span>
            <span v-if="draftDesign">{{ t('editSection.demoEdit.draft.design', { design: draftDesign }) }}</span>
            <span v-if="draft.updatedAt">{{ t('editSection.demoEdit.draft.updated', { when: formatInstant(draft.updatedAt, locale) }) }}</span>
          </p>
          <p :class="{ 'diw__loss': !sameEvent }" data-testid="draft-effect">
            {{ t(`editSection.demoEdit.draft.${sameEvent ? 'keeps' : 'replaces'}`, { design: takenDesign }) }}
          </p>
        </div>
        <div class="diw__actions">
          <button ref="first" type="button" class="diw__btn diw__btn--main" data-testid="draft-resume" @click="emit('resume')">
            {{ t('editSection.demoEdit.draft.resume') }}
          </button>
          <button type="button" class="diw__btn" data-testid="draft-take" @click="emit('take')">
            {{ t('editSection.demoEdit.draft.take') }}
          </button>
          <button type="button" class="diw__btn diw__btn--quiet" data-testid="draft-cancel" @click="emit('cancel')">
            {{ t('editSection.demoEdit.draft.cancel') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { formatCalendarDate, formatInstant } from '@/utils/creationDraft'

/**
 * An invitation is already begun on this device and another design was asked
 * for: what is saved, and what starting with the new design does to it. Decides
 * nothing itself; Escape and a click outside cancel.
 */
const props = defineProps({
  /** findResumableDraft's answer. */
  draft: { type: Object, required: true },
  /** The new design is for the same kind of event: the content stays. */
  sameEvent: { type: Boolean, default: false },
  design: { type: String, required: true },
})
const emit = defineEmits(['resume', 'take', 'cancel'])
const { t, locale } = useI18n()

const uid = useId()
const box = ref(null)
const first = ref(null)
const nameOf = (id) => DESIGN_PRESETS[id]?.name || ''
const draftDesign = computed(() => nameOf(props.draft.design))
const takenDesign = computed(() => nameOf(props.design))

let openedBy = null
onMounted(() => {
  openedBy = document.activeElement
  first.value?.focus()
})
onBeforeUnmount(() => { if (openedBy?.isConnected) openedBy.focus?.() })

function onKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('cancel')
    return
  }
  if (e.key !== 'Tab') return
  const buttons = [...box.value.querySelectorAll('button')]
  const at = e.shiftKey ? 0 : buttons.length - 1
  if (document.activeElement !== buttons[at]) return
  e.preventDefault()
  buttons[e.shiftKey ? buttons.length - 1 : 0].focus()
}
</script>

<style scoped>
.diw-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgb(16 24 40 / 0.45);
}
.diw {
  width: 100%;
  max-width: 460px;
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  box-sizing: border-box;
  padding: 24px;
  border-radius: 16px;
  background: #fff;
  color: #2f2b26;
  font: 400 15px/1.5 system-ui, sans-serif;
}
.diw h2 { margin: 0 0 12px; font: 600 20px/1.3 system-ui, sans-serif; color: inherit; }
.diw p { margin: 0 0 12px; }
.diw__saved { display: grid; gap: 2px; padding: 12px 14px; border-radius: 10px; background: #f6f1e3; }
.diw__loss { color: #b42318; }
.diw__actions { display: grid; gap: 8px; margin-top: 16px; }
.diw__btn {
  min-height: 48px;
  padding: 10px 16px;
  border: 1px solid #cfc8bb;
  border-radius: 999px;
  background: #fff;
  color: #2f2b26;
  font: 600 15px/1.2 system-ui, sans-serif;
  cursor: pointer;
}
.diw__btn--main { border-color: #2f2b26; background: #2f2b26; color: #fff; }
.diw__btn--quiet { border-color: transparent; font-weight: 500; }
.diw__btn:focus-visible { outline: 3px solid #c4956a; outline-offset: 2px; }
</style>
