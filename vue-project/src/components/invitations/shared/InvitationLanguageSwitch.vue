<template>
  <nav class="languages" :aria-label="t('invitation.languageSwitch')" data-testid="invitation-languages">
    <!-- A plain link: the page loads again in that language, dates and all. -->
    <a
      v-for="language in LANGUAGES"
      :key="language.code"
      :href="hrefFor(language.code)"
      :lang="language.code"
      :aria-label="language.name"
      :aria-current="language.code === locale ? 'true' : undefined"
      @click="carryReply"
    >{{ language.short }}</a>
  </nav>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { shortAddressIn } from '@/services/siteAddress'
import { carryReply } from '@/utils/replyDraft'

const LANGUAGES = [
  { code: 'mk', short: 'МК', name: 'Македонски' },
  { code: 'sq', short: 'SQ', name: 'Shqip' },
  { code: 'en', short: 'EN', name: 'English' },
]

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

/** The same invitation, the guest's own link included, in another language. */
function hrefFor(lang) {
  return shortAddressIn(lang, route.fullPath)
    || router.resolve({ name: route.name, params: { ...route.params, lang }, query: route.query }).href
}
</script>

<style scoped>
/* Above the opening animation: a guest who cannot read it needs this first. */
.languages {
  position: fixed;
  top: calc(10px + env(safe-area-inset-top));
  right: 10px;
  z-index: 1200;
  display: flex;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.88);
  box-shadow: 0 1px 6px rgb(0 0 0 / 0.18);
}
.languages a {
  display: grid;
  place-items: center;
  min-width: 44px;
  height: 44px;
  border-radius: 999px;
  font: 600 13px/1 system-ui, sans-serif;
  color: #4a4640;
  text-decoration: none;
}
.languages a[aria-current] { background: #2f2b26; color: #fff; }
</style>
