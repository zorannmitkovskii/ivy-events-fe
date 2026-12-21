<template>
  <BaseModal :open="!!household" :title="t('households.deleteTitle')" @close="$emit('close')">
    <p class="text">{{ t("households.deleteText", { name: household?.name || "" }) }}</p>
    <label class="check">
      <input v-model="withMembers" type="checkbox" data-testid="household-with-members" />
      {{ t("households.deleteMembersToo", { n: household?.everyone.length || 0 }) }}
    </label>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t("common.cancel") }}</ButtonMain>
      <ButtonMain variant="main" type="button" :disabled="busy" data-testid="household-delete-confirm" @click="$emit('confirm', withMembers)">
        {{ withMembers ? t("households.deleteAll") : t("households.ungroup") }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";

const { t } = useI18n();
const props = defineProps({
  household: { type: Object, default: null },
  busy: { type: Boolean, default: false },
  error: { type: String, default: "" },
});
defineEmits(["close", "confirm"]);

const withMembers = ref(false);
watch(() => props.household, () => { withMembers.value = false; });
</script>

<style scoped>
.text { margin: 0 0 14px; }
.check { display: flex; align-items: center; gap: 8px; font-weight: 600; cursor: pointer; }
.err { margin: 12px 0 0; font-size: 13px; font-weight: 600; color: var(--error); }
</style>
