<template>
  <div ref="root" class="menu" @keydown.esc.stop="close(true)" @focusout="onFocusOut">
    <button
      ref="trigger"
      type="button"
      :class="triggerClass"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-controls="id"
      :aria-label="ariaLabel || null"
      @click="open = !open"
    >
      {{ label }}
      <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg>
    </button>
    <!-- Out of the document when closed: a hidden link must not take the keyboard. -->
    <div v-if="open" :id="id" class="panel-menu" :class="{ end }" @click="close(false)">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

/** One button of the header that opens a short list of links. */
defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  ariaLabel: { type: String, default: '' },
  triggerClass: { type: String, default: 'menu-button' },
  end: { type: Boolean, default: false },
})

const open = ref(false)
const root = ref(null)
const trigger = ref(null)

function close(backToButton) {
  if (!open.value) return
  open.value = false
  if (backToButton) trigger.value?.focus()
}
function onFocusOut(event) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget)) close(false)
}
function onPointerDown(event) {
  if (!root.value?.contains(event.target)) close(false)
}
onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<style scoped>
.menu {position:relative}
.menu > button {display:inline-flex;align-items:center;gap:6px}
.menu > button svg {width:12px;height:12px;transition:transform .2s}
.menu > button[aria-expanded='true'] svg {transform:rotate(180deg)}
.menu-button {min-height:44px;padding:0 14px;border:0;border-radius:999px;background:none;font-size:15.5px;font-weight:500;color:var(--ink-2)}
.menu-button:hover,
.menu-button[aria-expanded='true'] {background:var(--mist-2);color:var(--ink)}
.panel-menu {position:absolute;top:calc(100% + 8px);left:0;z-index:60;min-width:230px;padding:8px;border:1px solid var(--line);border-radius:var(--radius);background:var(--card);box-shadow:var(--shadow)}
.panel-menu.end {left:auto;right:0;min-width:170px}
.panel-menu :slotted(a),
.panel-menu :slotted(button) {display:flex;align-items:center;width:100%;min-height:44px;padding:8px 12px;border:0;border-radius:10px;background:none;font-size:16px;text-align:left;color:var(--ink)}
.panel-menu :slotted(a:hover),
.panel-menu :slotted(button:hover) {background:var(--mist-2);text-decoration:none !important}
.panel-menu :slotted([aria-current='page']),
.panel-menu :slotted([aria-pressed='true']) {font-weight:600;color:var(--ivy)}
@media (prefers-reduced-motion:reduce) {
  .menu > button svg {transition:none}
}
</style>
