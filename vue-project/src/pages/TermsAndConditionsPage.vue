<template>
  <SitePage>
    <!-- The same frame as the other site pages (FAQ, About): a page hero, then
         the text in the site's container as one reading column. It used to run
         from edge to edge of the window. -->
    <section class="page-hero">
      <div class="wrap">
        <Breadcrumb :current="$t('terms.title')" />
        <h1>{{ $t('terms.title') }}</h1>
        <p class="lead">{{ $t('terms.intro') }}</p>
        <p class="legal-updated">{{ $t('terms.lastUpdated') }}</p>
      </div>
    </section>

    <section class="section" style="padding-top: 0">
      <div class="wrap">
        <article class="prose legal" data-testid="terms">
          <template v-for="key in sectionKeys" :key="key">
            <h2>{{ $t(`terms.sections.${key}.title`) }}</h2>
            <p>{{ $t(`terms.sections.${key}.text`) }}</p>
          </template>
        </article>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import SitePage from "@/layouts/SitePage.vue";
import Breadcrumb from "@/components/ui/Breadcrumb.vue";

const sectionKeys = [
  "acceptance",
  "services",
  "accounts",
  "payment",
  "content",
  "liability",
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
