<template>
  <p v-if="text" :id="id" class="field-error" role="alert" :data-testid="id">{{ text }}</p>
</template>

<script setup>
/** What is wrong with the field above it. The field names it in `aria-describedby`. */
defineProps({ id: { type: String, required: true }, text: { type: String, default: '' } })
</script>

<style scoped>
.field-error {
  margin: -8px 0 0;
  font-family: var(--font-ui);
  font-size: 14.5px;
  line-height: 1.4;
  color: var(--error);
}
</style>
