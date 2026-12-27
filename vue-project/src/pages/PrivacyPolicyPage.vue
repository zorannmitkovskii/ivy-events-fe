<template>
  <SitePage>
    <!-- The same frame as the other site pages (FAQ, About): a page hero, then
         the text in the site's container as one reading column. It used to run
         from edge to edge of the window. -->
    <section class="page-hero">
      <div class="wrap">
        <Breadcrumb :current="$t('privacy.title')" />
        <h1>{{ $t('privacy.title') }}</h1>
        <p class="lead">{{ $t('privacy.intro') }}</p>
        <p class="legal-updated">{{ $t('privacy.lastUpdated') }}</p>
      </div>
    </section>

    <section class="section" style="padding-top: 0">
      <div class="wrap">
        <article class="prose legal" data-testid="privacy-policy">
          <template v-for="key in sectionKeys" :key="key">
            <h2>{{ $t(`privacy.sections.${key}.title`) }}</h2>
            <p>{{ $t(`privacy.sections.${key}.text`) }}</p>
          </template>

          <p>
            <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>
          </p>
        </article>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import SitePage from "@/layouts/SitePage.vue";
import Breadcrumb from "@/components/ui/Breadcrumb.vue";

// Kept out of the translations: vue-i18n reads a bare `@` as a linked key.
const CONTACT_EMAIL = "kontakt@ivyevents.mk";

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
