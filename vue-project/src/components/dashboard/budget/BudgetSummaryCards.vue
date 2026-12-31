<template>
  <section class="cards" :aria-label="t('budget.sums')">
    <BudgetStatCard :label="t('budget.plan')" :value="money(budget.plan)" data-sum="plan" />
    <BudgetStatCard :label="t('budget.agreed')" :value="money(budget.agreed)" :hint="t('budget.ofPlan', { percent: share(budget.agreed, budget.plan) })" :progress="share(budget.agreed, budget.plan)" data-sum="agreed" />
    <BudgetStatCard :label="t('budget.paid')" :value="money(budget.paid)" :hint="t('budget.ofAgreed', { percent: share(budget.paid, budget.agreed) })" :progress="share(budget.paid, budget.agreed)" data-sum="paid" />
    <BudgetStatCard :label="t('budget.debt')" :value="money(budget.debt)" :hint="t('budget.debtHint')" data-sum="debt" />
    <BudgetStatCard
      :label="t(over ? 'budget.overPlan' : 'budget.unallocated')"
      :value="money(over ? budget.overBy : budget.unallocated)"
      :hint="t(over ? 'budget.over' : 'budget.unallocatedHint')"
      variant="dark" data-sum="left"
    />
  </section>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatMoney } from "@/utils/agencyFormat";
import BudgetStatCard from "./BudgetStatCard.vue";

const { t, locale } = useI18n();
const props = defineProps({
  currency: { type: String, default: "MKD" },
  budget: { type: Object, required: true },
});
const over = computed(() => props.budget.overBy > 0);
const money = (v) => formatMoney(v, props.currency, locale.value);
const share = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
</script>

<style scoped>
.cards{
  display:grid;
  grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
  gap:12px;
}
.cards :deep(.card){ padding: 16px; }
.cards :deep(.stat-value){ font-size: 24px; }
@media (max-width: 600px){
  .cards{ grid-template-columns: 1fr 1fr; gap:10px; }
  .cards > :last-child{ grid-column: 1 / -1; }
  .cards :deep(.card){ padding: 14px; }
  .cards :deep(.stat-value){ font-size: 22px; }
}
</style>
