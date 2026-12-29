<template>
  <!-- Above the invitation, never over it: the opening, its hint and the
       language switch stay in the design's own frame (InvitationViewLayout). -->
  <header class="demo-bar" data-testid="demo-bar" @keydown.esc="aboutOpen && closeAbout()">
    <router-link v-slot="{ href, navigate }" custom :to="designs">
      <a class="demo-bar__back" :href="href" data-testid="demo-back" @click="goBack($event, navigate)">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="demo-bar__short">{{ t('editSection.demoEdit.back') }}</span>
        <span class="demo-bar__long">{{ t('editSection.demoEdit.backToDesigns') }}</span>
      </a>
    </router-link>
    <!-- The words about the design come with the site's full texts, a little
         after the example itself; until then the name is only a name. -->
    <button
      v-if="described"
      ref="aboutButton"
      type="button"
      class="demo-bar__example demo-bar__about"
      :aria-expanded="aboutOpen ? 'true' : 'false'"
      aria-controls="design-about"
      :aria-label="`${t('designs.about.button')}: ${name}`"
      data-testid="demo-about"
      @click="aboutOpen = !aboutOpen"
    ><span>{{ t('editSection.demoEdit.example') }}</span> {{ name }}
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <p v-else class="demo-bar__example"><span>{{ t('editSection.demoEdit.example') }}</span> {{ name }}</p>
    <TakeDesignLink class="demo-bar__edit" :design="design" data-testid="demo-edit-cta">
      <span class="demo-bar__short">{{ t('editSection.demoEdit.ctaShort') }}</span>
      <span class="demo-bar__long">{{ t('editSection.demoEdit.cta') }}</span>
    </TakeDesignLink>
    <section v-if="described" v-show="aboutOpen" id="design-about" class="demo-bar__panel" :aria-label="t('designs.about.button')" data-testid="design-about">
      <button type="button" class="demo-bar__close" :aria-label="t('designs.about.close')" @click="closeAbout">×</button>
      <DesignAbout :design="design" />
    </section>
  </header>
</template>

<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import TakeDesignLink from '@/components/invitations/shared/TakeDesignLink.vue'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { categorySlug, designAboutKey, designNameKey, hasCategoryPage } from '@/utils/designSeo'

// Not part of what a guest downloads with an invitation.
const DesignAbout = defineAsyncComponent(() => import('@/components/invitations/shared/DesignAbout.vue'))

/**
 * The bar on a design's own demo page: back to the designs, that this is an
 * example, and "Edit this invitation" (FD-06a §3). A guest never gets it.
 */
const { t, te } = useI18n()
const route = useRoute()
const router = useRouter()

const design = computed(() => route.params.design)
// The same name as the page's heading (designSeoText), in the page's language.
const name = computed(() => (te(designNameKey(design.value)) ? t(designNameKey(design.value)) : DESIGN_PRESETS[design.value]?.name || ''))

const described = computed(() => te(designAboutKey(design.value)) && te('designs.about.button'))
const aboutOpen = ref(false)
const aboutButton = ref(null)
watch(design, () => { aboutOpen.value = false })
function closeAbout() {
  aboutOpen.value = false
  aboutButton.value?.focus()
}

const designs = computed(() => {
  const category = DESIGN_PRESETS[design.value]?.category || 'WEDDING'
  const lang = route.params.lang || 'mk'
  return hasCategoryPage(category)
    ? { name: 'designsCategory', params: { lang, category: categorySlug(category) } }
    : { name: 'designs', params: { lang } }
})

/** Whoever came from the designs goes back to them as they left them: filters and place. */
function goBack(event, navigate) {
  const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
  if (plain && /^\/[a-z]{2}\/designs(?:[/?#]|$)/.test(window.history.state?.back || '')) {
    event.preventDefault()
    router.back()
    return
  }
  navigate(event)
}
</script>

<style scoped>
.demo-bar {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  min-height: calc(56px + env(safe-area-inset-top));
  padding: calc(4px + env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 4px max(12px, env(safe-area-inset-left));
  background: #fffdf8;
  border-bottom: 1px solid #e4dccd;
  color: #2f2b26;
  font: 500 14px/1.2 system-ui, sans-serif;
}
.demo-bar__back,
.demo-bar__back:hover { color: inherit; }
.demo-bar__back,
.demo-bar :deep(.demo-bar__edit) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  box-sizing: border-box;
  white-space: nowrap;
  text-decoration: none;
}
.demo-bar__back { justify-self: start; padding-right: 8px; }
.demo-bar__example {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.demo-bar__example span {
  margin-right: 6px;
  padding: 3px 8px;
  border-radius: 999px;
  background: #efe6d4;
  font-size: 12px;
  font-weight: 600;
}
.demo-bar__about {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 8px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.demo-bar__about svg { flex: none; margin-left: 4px; }
.demo-bar__about[aria-expanded='true'] svg { transform: rotate(180deg); }
.demo-bar__panel {
  position: absolute;
  top: 100%;
  left: 50%;
  box-sizing: border-box;
  width: min(480px, 100vw);
  max-height: 70dvh;
  overflow-y: auto;
  padding: 20px;
  border: 1px solid #e4dccd;
  border-radius: 0 0 16px 16px;
  background: #fffdf8;
  box-shadow: 0 14px 30px rgb(20 32 25 / 0.18);
  transform: translateX(-50%);
}
.demo-bar__close {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 44px;
  height: 44px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
}
.demo-bar :deep(.demo-bar__edit) {
  justify-self: end;
  padding: 0 20px;
  border-radius: 999px;
  background: #2f2b26;
  color: #fff;
  font-weight: 600;
}
.demo-bar :deep(.demo-bar__edit:hover) { background: #1f1c18; color: #fff; }
.demo-bar :is(a:focus-visible, button:focus-visible, :deep(.demo-bar__edit:focus-visible)) { outline: 3px solid #c4956a; outline-offset: 2px; border-radius: 999px; }
.demo-bar__long { display: none; }
@media (min-width: 768px) {
  .demo-bar__short { display: none; }
  .demo-bar__long { display: inline; }
}
/* A narrow phone: the two actions and that it is an example; the name is on the page. */
@media (max-width: 479px) {
  .demo-bar__example { font-size: 0; }
}
</style>
