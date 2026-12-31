<template>
  <ul v-if="services.length" class="service-prices" data-testid="service-prices">
    <li v-for="service in services" :key="service.id">
      <div class="line">
        <strong>{{ service.name }}</strong>
        <span class="price">{{ servicePrice(service, t, locale) }}</span>
      </div>
      <p v-if="facts(service).length" class="facts">{{ facts(service).join(' · ') }}</p>
      <p v-if="service.included" class="included">{{ service.included }}</p>
    </li>
  </ul>
</template>

<script setup>
/** What a vendor offers now, as everybody may read it (VD-09). */
import { useI18n } from 'vue-i18n'
import { servicePrice } from '@/utils/servicePrice'

defineProps({ services: { type: Array, default: () => [] } })

const { t, locale } = useI18n()

function facts(service) {
  return [
    service.duration,
    service.minimum && t('vendorServices.minimumOf', { n: service.minimum }),
  ].filter(Boolean)
}
</script>

<style scoped>
.service-prices { list-style: none; margin: 0 0 20px; padding: 0; }
.service-prices li { padding: 12px 0; border-bottom: 1px solid var(--line, var(--rule, #e3ded3)); }
.line { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; }
.line strong { overflow-wrap: anywhere; }
.price { font-weight: 600; }
.facts, .included { margin: 4px 0 0; font-size: 14px; color: var(--ink-3, var(--soft, #5d6b63)); white-space: pre-line; overflow-wrap: anywhere; }
</style>
