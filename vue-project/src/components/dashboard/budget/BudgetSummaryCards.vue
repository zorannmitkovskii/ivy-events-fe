<template>
  <section class="cards">
    <BudgetStatCard
      :label="t('budget.totalBudget')"
      :value="money(totalBudget)"
      variant="light"
    />

    <BudgetStatCard
      :label="t('budget.totalSpent')"
      :value="money(totalSpent)"
      :hint="t('budget.ofBudgetUsed', { percent: spentPercent })"
      :progress="spentPercent"
      variant="light"
    />

    <BudgetStatCard
      :label="t('budget.remaining')"
      :value="money(remaining)"
      :hint="t(remaining < 0 ? 'budget.over' : 'budget.safeToSpend')"
      variant="dark"
    />
  </section>
</template>

<script setup>
import { useI18n } from "vue-i18n";
import { formatMoney } from "@/utils/agencyFormat";
import BudgetStatCard from "./BudgetStatCard.vue";

const { t, locale } = useI18n();

const props = defineProps({
  currency: { type: String, default: "EUR" },
  totalBudget: { type: Number, required: true },
  totalSpent: { type: Number, required: true },
  remaining: { type: Number, required: true },
  spentPercent: { type: Number, required: true }
});

const money = (v) => formatMoney(v, props.currency, locale.value);
</script>

<style scoped>
.cards{
  display:grid;
  grid-template-columns: repeat(3, 1fr);
  gap:16px;
  margin-bottom:18px;
}

@media (max-width: 900px){
  .cards{ grid-template-columns: 1fr; }
}
</style>
