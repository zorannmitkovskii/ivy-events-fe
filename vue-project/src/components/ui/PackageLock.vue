<template>
  <p class="lock" role="status">
    <b>{{ t('packages.planning.title') }}</b>
    <router-link :to="{ name: 'dashboard.packages', params: { lang: locale } }" target="_blank">{{ t('packages.planning.action') }}</router-link>
  </p>
</template>

<script setup>
/** One line in place of a setting that comes with a larger package. */
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
</script>

<style scoped>
.lock { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; margin: 0; font-size: 14px; line-height: 1.4; color: var(--ink-2); }
.lock a { display: inline-flex; align-items: center; min-height: 44px; font-weight: 600; color: inherit; }
.lock a:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
</style>
