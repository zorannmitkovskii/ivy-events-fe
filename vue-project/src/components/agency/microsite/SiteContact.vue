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
import { useSiteText } from "./useSiteText";
import { languageName } from "./siteView";

const props = defineProps({ site: { type: Object, required: true } });
const { t, locale } = useSiteText();

const lines = computed(() => [
  { key: "email", value: props.site.email },
  { key: "phone", value: props.site.phone },
  { key: "location", value: [props.site.address, props.site.city].filter(Boolean).join(", ") },
  { key: "cities", value: (props.site.content?.cities || []).join(", ") },
  { key: "languages", value: (props.site.content?.languages || []).map((code) => languageName(code, locale.value)).join(", ") },
].filter((line) => line.value));
</script>
