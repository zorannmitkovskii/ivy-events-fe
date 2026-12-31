<template>
  <!-- For couples who are not ready for the invitation yet. -->
  <aside class="std-band" data-testid="std-band">
    <div>
      <h2>{{ $t('saveTheDate.band.title') }}</h2>
      <p>{{ $t('saveTheDate.band.text') }} {{ $t('saveTheDate.same') }}</p>
    </div>
    <router-link class="btn btn-ghost" :to="`/${lang}/save-the-date`">{{ $t('saveTheDate.band.button') }}</router-link>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
</script>

<style scoped>
.std-band {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px 32px;
  padding: 26px 28px;
  border: 1px solid var(--gold);
  border-radius: 18px;
  background: var(--card);
}
.std-band div { flex: 1 1 320px; }
.std-band h2 { font-size: 26px; }
.std-band p { margin-top: 8px; color: var(--ink-2); }
</style>
