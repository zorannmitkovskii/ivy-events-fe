<template>
  <div class="row-menu">
    <button
      ref="opener"
      type="button"
      class="row-menu__open"
      aria-haspopup="menu"
      :aria-expanded="place ? 'true' : 'false'"
      :aria-label="t('adminTable.moreFor', { name })"
      data-testid="row-menu"
      @click="toggle"
      @keydown.down.prevent="open"
    >{{ t('adminTable.more') }} <span aria-hidden="true">▾</span></button>

    <!-- On the page itself: the table scrolls and would cut it. -->
    <Teleport to="body">
      <ul
        v-if="place"
        ref="list"
        class="row-menu__list"
        role="menu"
        :aria-label="t('adminTable.moreFor', { name })"
        :style="place"
        @keydown="onKey"
        @focusout="onLeave"
      >
        <li v-for="action in actions" :key="action.key" role="none">
          <button
            type="button"
            role="menuitem"
            tabindex="-1"
            :class="{ danger: action.danger }"
            :data-testid="action.testid"
            @click="choose(action)"
          >{{ action.label }}</button>
        </li>
      </ul>
    </Teleport>
  </div>
</template>

<script setup>
/** The rare things to do with one row, by name, under one button (AUI-02). */
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps({
  /** Whose row it is; said with the button. */
  name: { type: String, required: true },
  /** `[{ key, label, run, danger?, testid? }]` */
  actions: { type: Array, required: true },
})

const { t } = useI18n()
const opener = ref(null)
const list = ref(null)
const place = ref(null)
const GAP = 4

const items = () => [...(list.value?.querySelectorAll('[role=menuitem]') ?? [])]

/** Under the button; above it when the window ends there. */
function locate() {
  const box = opener.value.getBoundingClientRect()
  const height = list.value?.offsetHeight ?? 0
  const above = box.bottom + GAP + height > window.innerHeight && box.top > height + GAP
  place.value = {
    top: `${above ? box.top - height - GAP : box.bottom + GAP}px`,
    right: `${Math.max(8, document.documentElement.clientWidth - box.right)}px`,
  }
  return box
}

async function open() {
  locate()
  listen(true)
  await nextTick()
  locate()
  items()[0]?.focus({ preventScroll: true })
}

function close({ back = true } = {}) {
  if (!place.value) return
  place.value = null
  listen(false)
  if (back) opener.value?.focus({ preventScroll: true })
}

const toggle = () => (place.value ? close() : open())

/** Focus goes back first, so a dialog opened from here returns to this row. */
function choose(action) {
  close()
  action.run()
}

function onKey(event) {
  const all = items()
  const at = all.indexOf(document.activeElement)
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key]
  if (to !== undefined) {
    event.preventDefault()
    all[(to + all.length) % all.length]?.focus()
  } else if (event.key === 'Escape' || event.key === 'Tab') {
    event.preventDefault()
    close()
  }
}

function onLeave(event) {
  if (event.relatedTarget && !list.value?.contains(event.relatedTarget) && event.relatedTarget !== opener.value) close({ back: false })
}

const away = (event) => {
  if (!list.value?.contains(event.target) && !opener.value?.contains(event.target)) close({ back: false })
}
/** The menu stays with its button while the page moves, and goes when the button does. */
function moved() {
  const box = locate()
  if (box.bottom < 0 || box.top > window.innerHeight) close({ back: false })
}

function listen(on) {
  const act = on ? 'addEventListener' : 'removeEventListener'
  document[act]('pointerdown', away, true)
  window[act]('scroll', moved, true)
  window[act]('resize', moved)
}
onBeforeUnmount(() => listen(false))
</script>

<style>
.row-menu__open { min-height: 40px; padding: 0 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink-2); font: 500 14px var(--font-ui); white-space: nowrap; cursor: pointer; }
.row-menu__open:hover, .row-menu__open[aria-expanded='true'] { background: var(--sunken); color: var(--ink); }
.row-menu__list { position: fixed; z-index: 900; min-width: 200px; max-width: calc(100vw - 16px); margin: 0; padding: 6px; list-style: none; border: 1px solid var(--line-2); border-radius: 10px; background: var(--surface); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18); font-family: var(--font-ui); }
.row-menu__list button { width: 100%; min-height: 44px; padding: 0 12px; border: 0; border-radius: 6px; background: none; color: var(--ink); font: 500 15px var(--font-ui); text-align: left; cursor: pointer; }
.row-menu__list button:hover, .row-menu__list button:focus-visible { background: var(--sunken); }
.row-menu__list button.danger { color: var(--error); }
.row-menu__open:focus-visible, .row-menu__list button:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
</style>
