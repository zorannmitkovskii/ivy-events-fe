<template>
  <div class="gift-field">
    <label :for="id">{{ label }}</label>
    <slot />
    <small v-if="hint" :id="`${id}-hint`" class="gift-hint">{{ hint }}</small>
    <small v-if="error" :id="`${id}-error`" class="gift-error">{{ error }}</small>
  </div>
</template>

<script setup>
defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
})
</script>
