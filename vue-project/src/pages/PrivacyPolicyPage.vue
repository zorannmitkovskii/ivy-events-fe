<template>
  <LegalDocument
    doc="privacy"
    testid="privacy-policy"
    :sections="SECTIONS"
    :quick-links="['guests', 'photos', 'retention', 'rights']"
    :aliases="{ data: ['photos'] }"
  >
    <template #contact>
      <p><a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a></p>
    </template>
  </LegalDocument>
</template>

<script setup>
import LegalDocument from "@/components/legal/LegalDocument.vue";

// Kept out of the translations: vue-i18n reads a bare `@` as a linked key.
const CONTACT_EMAIL = "kontakt@ivyevents.mk";

const SECTIONS = [
  "controller",
  "data",
  "purpose",
  "guests",
  "gifts",
  "sharing",
  "cookies",
  "retention",
  "rights",
  "security",
  "changes",
  "contact",
];
</script>
