<template>
  <!-- Above the invitation, never over it: the opening, its hint and the
       language switch stay in the design's own frame (InvitationViewLayout). -->
  <header class="demo-bar" data-testid="demo-bar">
    <router-link v-slot="{ href, navigate }" custom :to="designs">
      <a class="demo-bar__back" :href="href" data-testid="demo-back" @click="goBack($event, navigate)">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="demo-bar__short">{{ t('editSection.demoEdit.back') }}</span>
        <span class="demo-bar__long">{{ t('editSection.demoEdit.backToDesigns') }}</span>
      </a>
    </router-link>
    <p class="demo-bar__example"><span>{{ t('editSection.demoEdit.example') }}</span> {{ name }}</p>
    <TakeDesignLink class="demo-bar__edit" :design="design" data-testid="demo-edit-cta">
      <span class="demo-bar__short">{{ t('editSection.demoEdit.ctaShort') }}</span>
      <span class="demo-bar__long">{{ t('editSection.demoEdit.cta') }}</span>
    </TakeDesignLink>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import TakeDesignLink from '@/components/invitations/shared/TakeDesignLink.vue'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { categorySlug, hasCategoryPage } from '@/utils/designSeo'

/**
 * The bar on a design's own demo page: back to the designs, that this is an
 * example, and "Edit this invitation" (FD-06a §3). A guest never gets it.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const design = computed(() => route.params.design)
const name = computed(() => DESIGN_PRESETS[design.value]?.name || '')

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
.demo-bar :deep(.demo-bar__edit) {
  justify-self: end;
  padding: 0 20px;
  border-radius: 999px;
  background: #2f2b26;
  color: #fff;
  font-weight: 600;
}
.demo-bar :deep(.demo-bar__edit:hover) { background: #1f1c18; color: #fff; }
.demo-bar :is(a:focus-visible, :deep(a:focus-visible)) { outline: 3px solid #c4956a; outline-offset: 2px; border-radius: 999px; }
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
