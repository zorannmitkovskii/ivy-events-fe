<template>
  <!-- The page is made anew as the editor (utils/invitationPageKey), so Back
       from there is asked about by the editor's own leave question. -->
  <router-link class="demo-edit" :to="to" data-testid="demo-edit-cta" @click="takeCategory">
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3zM14 7l3 3"
        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
      />
    </svg>
    {{ t('editSection.demoEdit.cta') }}
  </router-link>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { onboardingStore, setSelectedCategory } from '@/store/onboarding.store'

/**
 * FD-06a §3: "Edit this invitation" on a design's demo, for a visitor who is
 * not signed in. It opens the editor with this design as a new invitation —
 * no account, no earlier steps; the draft stays on this device (INV-104).
 */
const { t } = useI18n()
const route = useRoute()

const to = computed(() => ({
  name: 'weddingInvitation',
  params: { lang: route.params.lang || 'mk', design: route.params.design },
  query: { edit: 'true', new: '1' },
}))

// Offered on the wedding designs only: a category chosen earlier for another
// event (a company's) must not stay on this one.
function takeCategory() {
  if (onboardingStore.selectedCategory && onboardingStore.selectedCategory !== 'WEDDING') setSelectedCategory('WEDDING')
}
</script>

<style scoped>
/* Above the opening animation, like the language switch: the way in must not
   wait for the envelope to be opened. */
.demo-edit {
  position: fixed;
  left: 50%;
  bottom: calc(16px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  z-index: 1200;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 12px 22px;
  border-radius: 999px;
  background: #2f2b26;
  color: #fff;
  font: 600 15px/1.2 system-ui, sans-serif;
  text-decoration: none;
  white-space: nowrap;
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.28);
}
.demo-edit:hover { background: #1f1c18; color: #fff; }
.demo-edit:focus-visible { outline: 3px solid #c4956a; outline-offset: 3px; }
</style>
