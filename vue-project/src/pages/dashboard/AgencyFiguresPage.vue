<template>
  <!-- Another report is another screen: nothing chosen on one carries over to the next. -->
  <AgencyFigures :key="kind" :kind="kind" />
</template>

<script setup>
import AgencyFigures from '@/components/agency/reports/AgencyFigures.vue'

defineProps({ kind: { type: String, required: true } })
</script>
