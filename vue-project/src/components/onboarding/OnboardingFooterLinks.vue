<template>
  <div class="footer-links">
    <!-- The language stays: a named route keeps the page's own :lang. -->
    <RouterLink class="link" :to="{ name: 'faq' }">
      {{ $t('onboarding.footer.help') }}
    </RouterLink>
    <span class="sep" aria-hidden="true">•</span>
    <RouterLink class="link" :to="{ name: 'privacy' }">
      {{ $t('onboarding.footer.privacy') }}
    </RouterLink>
  </div>
</template>

<script setup>
import { RouterLink } from "vue-router";
</script>

<style scoped>
.footer-links {
  display: flex;
  gap: 12px;
  justify-content: center;
  align-items: center;
  /* Room under it for a phone browser's own bar. */
  padding: 8px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  font-size: 13px;
  color: rgba(51, 67, 56, 0.75);
}

.link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  text-decoration: none;
  color: rgba(51, 67, 56, 0.85);
}

.link:hover {
  color: var(--brand-main);
  text-decoration: underline;
}

.sep {
  opacity: 0.6;
}
</style>
