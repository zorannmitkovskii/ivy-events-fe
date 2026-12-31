<template>
  <p v-if="lines.length" data-testid="site-contact">
    <template v-for="line in lines" :key="line.key">
      <strong>{{ t(`agencySite.contact.${line.key}`) }}:</strong> {{ line.value }}<br />
    </template>
  </p>
</template>

<script setup>
/** The agency's public contact, the same on every model of its page. */
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps({ site: { type: Object, required: true } });
const { t } = useI18n();

const lines = computed(() => [
  { key: "email", value: props.site.email },
  { key: "phone", value: props.site.phone },
  { key: "location", value: [props.site.address, props.site.city].filter(Boolean).join(", ") },
].filter((line) => line.value));
</script>
