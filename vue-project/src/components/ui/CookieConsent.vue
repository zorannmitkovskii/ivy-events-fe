<template>
  <div
    v-if="visible"
    ref="bar"
    class="cookie-consent"
    role="dialog"
    aria-modal="false"
    :aria-label="t('cookieConsent.title')"
  >
    <div class="cc-body">
      <p class="cc-title">{{ t('cookieConsent.title') }}</p>
      <p class="cc-text">
        {{ t('cookieConsent.text') }}
        <router-link class="cc-more" :to="{ name: 'privacy', params: { lang }, hash: '#cookies' }">{{ t('cookieConsent.details') }}</router-link>
      </p>
    </div>

    <div class="cc-actions">
      <button type="button" class="cc-btn" data-track="cookie-decline" @click="decline">
        {{ t('cookieConsent.decline') }}
      </button>
      <button type="button" class="cc-btn" data-track="cookie-accept" @click="accept">
        {{ t('cookieConsent.accept') }}
      </button>
    </div>
  </div>
</template>

<script setup>
/**
 * The consent gate (IVY-906).
 *
 * <p>Shown once, until answered. Declining is a button of the same size as
 * accepting and one click away — a banner where refusing is harder than
 * agreeing is not consent, and it is the version regulators write about.
 *
 * <p>Deliberately not a modal that traps focus or blocks the page. Nothing here
 * is required to read the site, so nothing here should stand in front of it.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { consentState, setConsent } from '@/composables/useSiteAnalytics'

const { t } = useI18n()
const visible = ref(false)
const route = useRoute()
const lang = computed(() => route.params?.lang || 'mk')

/** How much of the screen it takes, so what has the focus is brought above it, not behind it (UI-05). */
const bar = ref(null)
let size = null
watch(visible, async () => {
  size?.disconnect()
  await nextTick()
  if (!bar.value || typeof ResizeObserver !== 'function') return
  size = new ResizeObserver(() => {
    if (bar.value) document.documentElement.style.setProperty('--consent-height', `${bar.value.offsetHeight}px`)
  })
  size.observe(bar.value)
})
onBeforeUnmount(() => size?.disconnect())

onMounted(() => {
  // A visitor who already answered is never asked again. A browser that
  // refuses storage reads as unanswered, and gets asked each visit — annoying,
  // but the alternative is counting somebody who never agreed.
  visible.value = consentState() === null
})

function accept() {
  setConsent(true)
  visible.value = false
}

function decline() {
  setConsent(false)
  visible.value = false
}
</script>

<style scoped>
/*
  Self-contained on purpose. The 2026 design system lives under `.ivy-site` and
  this banner renders in App.vue, outside it — design-system class names would
  arrive unstyled here. The tokens are global, so those are used directly.
*/
.cookie-consent {
  position: fixed;
  z-index: 1080;
  left: 16px;
  right: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  align-items: center;
  justify-content: space-between;
  max-width: 720px;
  margin: 0 auto;
  padding: 16px 18px;
  border: 1px solid var(--line, #d6ded4);
  border-radius: 12px;
  background: var(--card, #ffffff);
  color: var(--ink, #142019);
  box-shadow: 0 10px 30px rgba(20, 32, 25, 0.16);
  font-size: 14px;
  line-height: 1.45;
}

.cc-body {
  flex: 1 1 320px;
  min-width: 0;
}

.cc-title {
  margin: 0 0 2px;
  font-weight: 600;
}

.cc-text {
  margin: 0;
  color: var(--ink-2, #4b5a52);
}

.cc-actions {
  display: flex;
  gap: 8px;
  flex: 0 0 auto;
}

/* One look for both answers: neither is the easier one. */
.cc-btn {
  font: inherit;
  font-weight: 600;
  min-height: 44px;
  padding: 8px 20px;
  border: 1px solid var(--ivy, #1e3d30);
  border-radius: 8px;
  background: transparent;
  color: var(--ivy, #1e3d30);
  cursor: pointer;
}

.cc-btn:hover {
  background: var(--mist-2, #f0f4ee);
}

.cc-more {
  color: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.cc-btn:focus-visible {
  outline: 2px solid var(--gold, #c99b4a);
  outline-offset: 2px;
}

@media (max-width: 520px) {
  .cookie-consent {
    left: 12px;
    right: 12px;
    bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    gap: 10px;
    align-items: stretch;
    padding: 12px;
    /* Large letters or a zoomed page: it scrolls, and both answers stay in reach. */
    max-height: 60vh;
    overflow-y: auto;
  }

  .cc-body {
    flex-basis: 100%;
  }

  .cc-actions {
    flex-wrap: wrap;
    width: 100%;
  }

  .cc-btn {
    flex: 1;
  }
}

/*
  Never on top of the page's main button.

  The steps of making an invitation: in the page, above it, so "Next" and
  "Continue" are free wherever the page is scrolled to.
*/
:global(html:has(.category-page, .basics-page, .invitations-page) .cookie-consent) {
  position: static;
  margin: 12px auto;
  width: calc(100% - 32px);
}

/* The public site's phone-only bar waits for the answer: two bars would leave little of the page. */
:global(html:has(.cookie-consent) .sticky-cta) {
  display: none !important;
}

/* Editing on a phone: the editor's buttons are at the bottom, so on top. */
:global(html:has(.mobile-edit-controls, .mobile-sheet) .cookie-consent) {
  top: 64px;
  bottom: auto;
}

/* Editing on a computer: beside the settings panel, not over its fields. */
@media (min-width: 1024px) {
  :global(html:has(.inv-layout--split) .cookie-consent) {
    right: 450px;
    max-width: 560px;
  }
}

/* Room to scroll the end of a page clear of it (a form's "Continue"). */
:global(body:has(.cookie-consent):not(:has(.inv-layout, .category-page, .basics-page, .invitations-page))) {
  padding-bottom: calc(var(--consent-height, 90px) + 40px);
}

/* What gets the focus comes to rest above it. */
:global(html:has(.cookie-consent):not(:has(.inv-layout, .category-page, .basics-page, .invitations-page))) {
  scroll-padding-bottom: calc(var(--consent-height, 90px) + 28px);
}
</style>
