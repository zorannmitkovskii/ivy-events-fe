<template>
  <SitePage>
    <article class="legal" data-testid="privacy-policy">
      <p class="tag">{{ $t('terms.heroEyebrow') }}</p>
      <h1>{{ $t('privacy.title') }}</h1>
      <p class="legal-lead">{{ $t('privacy.intro') }}</p>
      <p class="legal-updated">{{ $t('privacy.lastUpdated') }}</p>

      <!-- Same one-column legal layout as the terms page. -->
      <template v-for="key in sectionKeys" :key="key">
        <h2>{{ $t(`privacy.sections.${key}.title`) }}</h2>
        <p>{{ $t(`privacy.sections.${key}.text`) }}</p>
      </template>

      <p>
        <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>
      </p>
    </article>
  </SitePage>
</template>

<script setup>
import SitePage from "@/layouts/SitePage.vue";

// Kept out of the translations: vue-i18n reads a bare `@` as a linked key.
const CONTACT_EMAIL = "hello@ivyevents.mk";

const sectionKeys = [
  "controller",
  "data",
  "purpose",
  "guests",
  "sharing",
  "cookies",
  "retention",
  "rights",
  "security",
  "changes",
  "contact",
];
</script>

<style scoped>
.legal-updated {
  margin-top: 18px;
  font-family: var(--font-ui);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-4);
}
</style>
