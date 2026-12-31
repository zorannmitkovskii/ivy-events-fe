<template>
  <div class="fields">
    <div class="pair">
      <label><span>{{ t('resources.stock.total') }} *</span><input v-model.number="stock.total" type="number" min="1" max="1000000" required data-testid="stock-total" /></label>
      <label><span>{{ t('resources.stock.out') }}</span><input v-model.number="stock.outOfUse" type="number" min="0" :max="stock.total || 1000000" data-testid="stock-out" /></label>
    </div>
    <p class="hint">{{ t('resources.stock.hint') }}</p>
  </div>
</template>

<script setup>
/** How many pieces there are and how many of them are not to be given out (VD-41). */
import { useI18n } from 'vue-i18n'

const stock = defineModel({ type: Object, required: true })
const { t } = useI18n()
</script>

<style scoped src="./fields.css"></style>
