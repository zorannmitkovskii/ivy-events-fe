<template>
  <!-- A smaller package: what is here can be read, a change needs the next package. -->
  <div v-if="locked" class="planning-notice" role="status" data-testid="planning-notice">
    <p><b>{{ t('packages.planning.title') }}</b> {{ t('packages.planning.body') }}</p>
    <router-link class="btn btn-primary btn-sm" :to="{ name: 'dashboard.packages', params: { lang: locale } }">{{ t('packages.planning.action') }}</router-link>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { managementLocked, planningLocked } from '@/store/eventPackages.store'

const props = defineProps({
  /** Budget and tasks come with a higher package than tables. */
  management: { type: Boolean, default: false },
})
const locked = computed(() => (props.management ? managementLocked() : planningLocked()))

const { t, locale } = useI18n()
</script>

<style scoped>
.planning-notice {display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;margin-bottom:20px;padding:16px 20px;border:1px solid var(--line);border-radius:12px;background:var(--mist)}
.planning-notice p {flex:1 1 280px;margin:0;font-size:16px}
</style>
