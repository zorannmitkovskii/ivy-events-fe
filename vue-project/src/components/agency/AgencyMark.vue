<template>
  <img v-if="logo && !broken" class="agency-logo" :src="logo" :alt="name" @error="broken = true" />
  <strong v-else class="agency-name">{{ name }}</strong>
</template>

<script setup>
/** The agency's logo; its name when there is none or the picture cannot be loaded (AG-113). */
import { ref, watch } from 'vue'

const props = defineProps({
  logo: { type: String, default: null },
  name: { type: String, required: true },
})
const broken = ref(false)
watch(() => props.logo, () => { broken.value = false })
</script>

<style scoped>
.agency-logo { display: block; max-width: min(200px, 100%); max-height: 56px; object-fit: contain; }
.agency-name { overflow-wrap: anywhere; }
</style>
