<template>
  <LegalDocument doc="terms" testid="terms" :sections="SECTIONS" />
</template>

<script setup>
import LegalDocument from "@/components/legal/LegalDocument.vue";

const SECTIONS = [
  "acceptance",
  "services",
  "accounts",
  "payment",
  "content",
  "liability",
  "changes",
  "contact",
];
</script>
