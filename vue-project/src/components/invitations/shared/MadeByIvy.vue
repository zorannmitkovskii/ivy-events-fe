<template>
  <p class="made-by" data-testid="made-by">
    {{ t('invitation.madeBy') }} <a :href="IVY_SITE.url" target="_blank" rel="noopener">{{ IVY_SITE.name }}</a>
  </p>
</template>

<script setup>
/** Who made the invitation, at its bottom. The animated designs draw their own (AnimatedInvitation). */
import { useI18n } from 'vue-i18n';
import { IVY_SITE } from '@/config/ivySite.js';

const { t } = useI18n();
</script>

<style scoped>
.made-by {
  margin: 0;
  /* Clear of the sound button at the left. */
  padding: 24px 24px 64px;
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
  color: inherit;
}
/* The song's author follows right under it. */
.made-by:has(+ .music-credit) { padding-bottom: 0; }
.made-by a { color: inherit; }
</style>
