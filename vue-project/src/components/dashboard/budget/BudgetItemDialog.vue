<template>
  <BaseModal :open="open" :title="item ? t('budget.changeItem') : t('budget.addExpense')" @close="$emit('close')">
    <form id="budget-item" class="form" novalidate @submit.prevent="submit">
      <label class="wide"><span>{{ t('budget.item') }} *</span>
        <input id="budget-item-name" v-model.trim="form.name" class="input" type="text" maxlength="255" :placeholder="t('budget.itemPh')" :aria-invalid="tried && !form.name" />
      </label>
      <label><span>{{ t('budget.category') }}</span>
        <select v-model="form.category" class="input"><option v-for="code in BUDGET_CATEGORIES" :key="code" :value="code">{{ t(`budget.categoryNames.${code}`) }}</option></select>
      </label>
      <label><span>{{ t('budget.vendor') }}</span><input v-model.trim="form.vendorName" class="input" type="text" maxlength="200" /></label>
      <label><span>{{ t('budget.planned') }} ({{ currency }})</span>
        <input id="budget-item-planned" v-model="form.planned" class="input" type="number" min="0" step="0.01" inputmode="decimal" />
      </label>
      <label><span>{{ t('budget.agreed') }} ({{ currency }})</span>
        <input id="budget-item-agreed" v-model="form.agreed" class="input" type="number" min="0" step="0.01" inputmode="decimal" :disabled="item?.fromBooking" />
        <small v-if="item?.fromBooking">{{ t('budget.fromBooking') }}</small>
      </label>
      <label v-if="!item"><span>{{ t('budget.alreadyPaid') }} ({{ currency }})</span>
        <input id="budget-item-paid" v-model="form.paid" class="input" type="number" min="0" step="0.01" inputmode="decimal" />
      </label>
      <label><span>{{ t('budget.due') }}</span><DateInput v-model="form.dueDate" input-class="input" /></label>
      <label><span>{{ t('budget.responsible') }}</span>
        <input v-model.trim="form.responsible" class="input" type="text" maxlength="120" list="budget-people" autocomplete="off" />
        <datalist id="budget-people"><option v-for="name in people" :key="name" :value="name" /></datalist>
      </label>
      <label class="wide"><span>{{ t('budget.note') }}</span><textarea v-model.trim="form.note" class="input" rows="2" maxlength="2000"></textarea></label>
      <p v-if="error || failure" class="err wide" role="alert">{{ error || failure }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="budget-item" :loading="saving">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** One thing the event pays for. A plan is enough to begin with; what is agreed and paid comes later (AG-91). */
import { reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DateInput from "@/components/generic/DateInput.vue";
import { BUDGET_CATEGORIES } from "@/enums/BudgetCategory";

const props = defineProps({
  open: Boolean,
  /** The item being corrected; null for a new one. */
  item: { type: Object, default: null },
  currency: { type: String, default: "MKD" },
  /** Names to pick from; another can be typed. */
  people: { type: Array, default: () => [] },
  failure: { type: String, default: "" },
  saving: Boolean,
});
const emit = defineEmits(["close", "save"]);
const { t } = useI18n();

const EMPTY = { name: "", category: "OTHER", vendorName: "", responsible: "", planned: "", agreed: "", paid: "", dueDate: "", note: "" };
const form = reactive({ ...EMPTY });
const tried = ref(false);
const error = ref("");

watch(() => props.open, (open) => {
  if (!open) return;
  tried.value = false;
  error.value = "";
  for (const key of Object.keys(EMPTY)) form[key] = key === "paid" ? "" : props.item?.[key] ?? EMPTY[key];
}, { immediate: true });

const number = (value) => (value === "" || value == null ? null : Number(value));

function submit() {
  tried.value = true;
  const planned = number(form.planned);
  const paid = props.item ? null : number(form.paid);
  // Bought on the spot: the price is what was given for it.
  const agreed = number(form.agreed) ?? (paid > 0 ? paid : null);
  error.value = !form.name ? t("budget.needName")
    : planned == null && agreed == null ? t("budget.needAmount")
      : [planned, agreed, paid].some((value) => value < 0) ? t("budget.notNegative")
        : paid > agreed ? t("budget.paidTooMuch") : "";
  if (error.value) return;
  emit("save", {
    name: form.name, category: form.category, vendorName: form.vendorName || null, responsible: form.responsible || null,
    note: form.note || null, planned, agreed, dueDate: form.dueDate || null,
  }, paid);
}
</script>

<style scoped src="./budget-form.css"></style>
