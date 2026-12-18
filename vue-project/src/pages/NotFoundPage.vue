<template>
  <SitePage>
    <section class="not-found" data-testid="not-found">
      <p class="tag">404</p>
      <h1>{{ $t('notFound.title') }}</h1>
      <p class="not-found__lead">{{ $t('notFound.lead') }}</p>
      <div class="not-found__actions">
        <router-link class="btn btn-primary" :to="{ name: 'home', params: { lang } }">
          {{ $t('notFound.home') }}
        </router-link>
        <router-link class="btn btn-ghost" :to="{ name: 'designs', params: { lang } }">
          {{ $t('notFound.designs') }}
        </router-link>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import SitePage from "@/layouts/SitePage.vue";

// Every address nobody defined lands here instead of on the home page, so a
// mistyped or expired link says so rather than looking like a working page.
const route = useRoute();
const lang = computed(() => route.params.lang || "mk");
</script>

<style scoped>
.not-found {
  max-width: 640px;
  margin: 0 auto;
  padding: 96px 24px 120px;
  text-align: center;
}

.not-found__lead {
  margin: 16px auto 32px;
  color: var(--ink-2);
}

.not-found__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}
</style>
