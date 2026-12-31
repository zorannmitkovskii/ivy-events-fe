<template>
  <BaseModal :open="open" :title="t(budget ? 'budget.changePlan' : 'budget.createBudget')" @close="close">
    <form class="form" @submit.prevent="submit">
      <div class="field">
        <label>{{ t("budget.budgetDialog.name") }} *</label>
        <input
          class="input"
          v-model="draft.name"
          :placeholder="t('budget.budgetDialog.namePh')"
          required
        />
      </div>

      <div v-if="!budget" class="field">
        <label>{{ t("budget.budgetDialog.description") }}</label>
        <input
          class="input"
          v-model="draft.description"
          :placeholder="t('budget.budgetDialog.descriptionPh')"
        />
      </div>

      <div class="two">
        <div class="field">
          <label>{{ t("budget.budgetDialog.amount") }} *</label>
          <input
            class="input"
            type="number"
            v-model.number="draft.amount"
            min="0"
            step="0.01"
            placeholder="0.00"
            required
          />
        </div>

        <div class="field">
          <label>{{ t("budget.budgetDialog.currency") }} *</label>
          <select class="input" v-model="draft.currency" required>
            <option v-for="c in currencies" :key="c" :value="c">{{ c }}</option>
          </select>
        </div>
      </div>

      <div v-if="error || failure" class="err" role="alert">{{ error || failure }}</div>
    </form>

    <template #footer>
      <ButtonMain variant="outline" type="button" @click="close">
        {{ t("common.cancel") }}
      </ButtonMain>
      <ButtonMain variant="main" type="button" :loading="saving" @click="submit">
        {{ t("common.save") }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";

const { t } = useI18n();

const props = defineProps({
  open: Boolean,
  /** What the server answered, and whether it still is. */
  failure: { type: String, default: "" },
  saving: Boolean,
  /** The budget being corrected; null for a new one. */
  budget: { type: Object, default: null },
  /** What the event is planned in; an agency's event brings its own. */
  currency: { type: String, default: "MKD" },
});

const emit = defineEmits(["close", "save"]);

const USUAL = ["MKD", "EUR", "USD"];
const currencies = computed(() => (USUAL.includes(props.currency) ? USUAL : [props.currency, ...USUAL]));
const draft = reactive({ name: "", description: "", amount: 0, currency: "MKD" });
const error = ref("");

watch(
  () => props.open,
  (v) => {
    if (!v) return;
    draft.name = props.budget?.name ?? "";
    draft.description = "";
    draft.amount = props.budget?.plan ?? 0;
    draft.currency = props.currency;
    error.value = "";
  }
);

function close() {
  emit("close");
}

function submit() {
  error.value = "";

  if (!draft.name.trim()) {
    error.value = t("budget.budgetDialog.nameRequired");
    return;
  }
  if (!(draft.amount > 0)) {
    error.value = t("budget.budgetDialog.amountRequired");
    return;
  }

  emit("save", {
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    amount: draft.amount,
    currency: draft.currency,
  });
}
</script>

<style scoped>
.form { display: grid; gap: 16px; }

.field label {
  font-size: 13px;
  font-weight: 600;
  color: var(--brand-main);
  display: block;
  margin-bottom: 6px;
}

.input {
  width: 100%;
  border: 2px solid var(--neutral-300);
  background: var(--bg-main);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  color: var(--brand-main);
  outline: none;
  transition: border-color 0.2s ease;
}
.input:focus {
  border-color: var(--brand-gold);
}

.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

@media (max-width: 600px) {
  .two { grid-template-columns: 1fr; }
}

.err {
  margin-top: 2px;
  font-size: 12px;
  color: var(--error);
  font-weight: 600;
}
</style>
