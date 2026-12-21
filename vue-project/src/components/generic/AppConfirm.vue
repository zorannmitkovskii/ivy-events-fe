<template>
  <BaseModal :open="confirmState.open" :title="t('common.confirmTitle')" @close="settleConfirm(false)">
    <p class="app-confirm__text" data-testid="confirm-text">{{ confirmState.message }}</p>
    <template #footer>
      <button type="button" class="app-confirm__btn" data-testid="confirm-cancel" @click="settleConfirm(false)">
        {{ t("common.cancel") }}
      </button>
      <button
        type="button"
        class="app-confirm__btn app-confirm__btn--main"
        :class="{ 'app-confirm__btn--danger': confirmState.danger }"
        data-testid="confirm-ok"
        @click="settleConfirm(true)"
      >
        {{ confirmState.confirmLabel || t(confirmState.danger ? "common.delete" : "common.confirm") }}
      </button>
    </template>
  </BaseModal>
</template>

<script setup>
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import { confirmState, settleConfirm } from "@/composables/useConfirm";

const { t } = useI18n();
</script>

<style scoped>
.app-confirm__text {
  margin: 0;
  overflow-wrap: anywhere;
}

.app-confirm__btn {
  min-height: 44px;
  padding: 8px 18px;
  border: 1px solid var(--line, #d9d5ca);
  border-radius: 10px;
  background: var(--card, #fff);
  color: var(--ink, #142019);
  font-size: 15px;
}

.app-confirm__btn--main {
  border-color: var(--ivy, #1f4d3a);
  background: var(--ivy, #1f4d3a);
  color: var(--on-ivy, #fff);
}

.app-confirm__btn--danger {
  border-color: #a4312a;
  background: #a4312a;
  color: #fff;
}

.app-confirm__btn:focus-visible {
  outline: 2px solid var(--ivy, #1f4d3a);
  outline-offset: 2px;
}
</style>

<style>
/* Asked from inside another modal, the question must be on top of it. */
.ivy-overlay:has(.app-confirm__text) {
  z-index: 10002;
}
</style>
