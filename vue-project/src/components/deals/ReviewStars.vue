<template>
  <span class="stars" role="img" :aria-label="t('vendorProfile.stars', { n: rating })">{{ '★'.repeat(rating) }}<span class="dim">{{ '★'.repeat(5 - rating) }}</span></span>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

defineProps({ rating: { type: Number, required: true } })
const { t } = useI18n()
</script>

<style scoped>
.stars { color: #a77f2f; letter-spacing: 1px; }
.dim { color: #cfc9bb; }
</style>
