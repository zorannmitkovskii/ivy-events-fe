<template>
  <article :id="itemId" class="faq-item" :class="{ open }">
    <div class="faq-row">
      <h3>
        <button
          class="faq-question"
          type="button"
          :aria-expanded="open ? 'true' : 'false'"
          :aria-controls="`${itemId}-answer`"
          @click="$emit('toggle')"
        >
          <span>{{ question }}</span>
          <svg class="faq-chevron" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"
                  stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </h3>
      <button class="faq-link" type="button" :aria-label="$t('faq.copyLink')" :title="$t('faq.copyLink')" @click="copyLink">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
          <path v-if="copied" d="m5 12.5 4.5 4.5L19 7.5" />
          <template v-else>
            <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
            <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
          </template>
        </svg>
      </button>
    </div>
    <p class="faq-copied" role="status">{{ copied ? $t('faq.copied') : byHand ? $t('faq.copyByHand') : '' }}</p>
    <input v-if="byHand" ref="address" class="faq-address" type="text" readonly :value="byHand" :aria-label="$t('faq.copyByHand')" data-testid="faq-address" @focus="$event.target.select()" />

    <div v-show="open" :id="`${itemId}-answer`" class="faq-answer">
      <p>{{ answer }}</p>
      <slot />
    </div>
  </article>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref } from 'vue'

/** One question. Its `itemId` is its address: /mk/faq#payment opens exactly this one. */
const props = defineProps({
  itemId: { type: String, required: true },
  question: { type: String, required: true },
  answer: { type: String, required: true },
  open: { type: Boolean, default: false },
})
defineEmits(['toggle'])

const COPIED_MS = 2500
const copied = ref(false)
/** The address to copy by hand, where the clipboard is not allowed. */
const byHand = ref('')
const address = ref(null)
let timer = null
onBeforeUnmount(() => clearTimeout(timer))

async function copyLink() {
  const link = `${window.location.origin}${window.location.pathname}#${props.itemId}`
  try {
    await navigator.clipboard.writeText(link)
    byHand.value = ''
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { copied.value = false }, COPIED_MS)
  } catch {
    byHand.value = link
    await nextTick()
    address.value?.focus()
  }
}
</script>

<style scoped>
.faq-item {
  border-top: 1px solid var(--line);
  /* Room for the sticky header when a link leads here. */
  scroll-margin-top: calc(var(--header-height) + 16px);
}

.faq-item:last-of-type {
  border-bottom: 1px solid var(--line);
}

.faq-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.faq-row h3 {
  flex: 1;
  min-width: 0;
  margin: 0;
  font: inherit;
  letter-spacing: normal;
}

.faq-question {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  min-height: 64px;
  padding: 14px 0;
  border: 0;
  background: none;
  color: var(--ink);
  font: inherit;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
}

.faq-chevron {
  flex: none;
  width: 22px;
  height: 22px;
  color: var(--ink-2);
  transition: transform 0.2s ease;
}

.open .faq-chevron {
  transform: rotate(180deg);
}

.faq-link {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-top: 8px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--ink-3);
  cursor: pointer;
}

.faq-link:hover {
  background: var(--mist-2);
  color: var(--ivy);
}

.faq-link svg {
  width: 18px;
  height: 18px;
}

.faq-question:focus-visible,
.faq-link:focus-visible {
  outline: 3px solid var(--moss);
  outline-offset: 2px;
  border-radius: 8px;
}

.faq-copied {
  margin: 0;
  font-size: 14px;
  color: var(--moss);
  text-align: right;
}

.faq-address {
  width: 100%;
  min-height: 48px;
  margin: 6px 0 16px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 16px;
}

.faq-answer {
  padding: 0 0 22px;
}

.faq-answer p {
  margin: 0;
  max-width: 60ch;
  color: var(--ink-2);
}

@media (prefers-reduced-motion: reduce) {
  .faq-chevron {
    transition: none;
  }
}
</style>
