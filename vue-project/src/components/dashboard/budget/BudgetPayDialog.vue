<template>
  <BaseModal :open="!!item" :title="t('budget.payFor', { name: item?.name })" @close="$emit('close')">
    <form id="budget-pay" class="form" novalidate @submit.prevent="submit">
      <p class="wide">{{ t('budget.payState', { agreed: money(item?.agreed), paid: money(item?.paid), debt: money(item?.debt) }) }}</p>
      <label><span>{{ t('budget.amount') }} ({{ currency }}) *</span>
        <input id="budget-pay-amount" v-model="form.amount" class="input" type="number" min="0.01" step="0.01" inputmode="decimal" />
      </label>
      <label><span>{{ t('budget.paidOn') }}</span><DateInput v-model="form.paidOn" input-class="input" /></label>
      <label><span>{{ t('budget.kindOf') }}</span>
        <select v-model="form.kind" class="input" data-testid="budget-pay-kind"><option v-for="kind in ['ADVANCE', 'INSTALLMENT', 'FINAL']" :key="kind" :value="kind">{{ t(`budget.kinds.${kind}`) }}</option></select>
      </label>
      <label><span>{{ t('budget.note') }}</span><input v-model.trim="form.note" class="input" type="text" maxlength="300" /></label>
      <p v-if="error || failure" class="err wide" role="alert">{{ error || failure }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="budget-pay" :loading="saving">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Money given now, on top of what was given before: an advance is never typed again with the last payment (AG-91). */
import { reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DateInput from "@/components/generic/DateInput.vue";
import { formatMoney } from "@/utils/agencyFormat";
import { todayISO } from "@/utils/date.js";

const props = defineProps({
  item: { type: Object, default: null },
  currency: { type: String, default: "MKD" },
  failure: { type: String, default: "" },
  saving: Boolean,
});
const emit = defineEmits(["close", "save"]);
const { t, locale } = useI18n();

const form = reactive({ id: "", amount: "", kind: "FINAL", paidOn: "", note: "" });
const error = ref("");
const money = (value) => formatMoney(value, props.currency, locale.value);

watch(() => props.item, (item) => {
  error.value = "";
  // One id for the whole dialog: a second click, or a retry after a lost answer, is the same payment.
  if (item) Object.assign(form, { id: crypto.randomUUID(), amount: item.debt, kind: "FINAL", paidOn: todayISO(), note: "" });
}, { immediate: true });
// What it is follows from how much it is, until somebody says otherwise.
watch(() => form.amount, (amount) => {
  if (props.item) form.kind = Number(amount) >= props.item.debt ? "FINAL" : props.item.paid > 0 ? "INSTALLMENT" : "ADVANCE";
});

function submit() {
  const amount = Number(form.amount);
  error.value = !(amount > 0) ? t("budget.expense.amountRequired")
    : amount > props.item.debt ? t("budget.moreThanDebt", { debt: money(props.item.debt) }) : "";
  if (error.value) return;
  emit("save", { ...form, amount, paidOn: form.paidOn || null, note: form.note || null });
}
</script>

<style scoped src="./budget-form.css"></style>
