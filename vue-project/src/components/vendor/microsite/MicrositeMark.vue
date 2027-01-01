<template>
  <img v-if="vendor.logoKey" class="mark" :src="publicImageUrl(vendor.logoKey)" :alt="vendor.name" />
  <template v-else>{{ vendor.name }}<slot /></template>
</template>

<script setup>
/** The studio's logo, or its name while there is none (VD-76). */
import { publicImageUrl } from '@/utils/publicImage'

defineProps({ vendor: { type: Object, required: true } })
</script>
