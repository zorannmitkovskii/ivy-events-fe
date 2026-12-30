<template>
  <div class="dash-page">
    <PageHeader :title="t('budget.title')" :subtitle="subtitle" />
    <PlanningNotice management />

    <!-- No toolbar before there is a budget: it had no buttons then and showed
         as an empty white bar above the empty state. -->
    <BudgetHeader
      v-if="hasBudget"
      :exportLabel="t('budget.export')"
      :addExpenseLabel="t('budget.addExpense')"
      :createBudgetLabel="t('budget.createBudget')"
      :hasBudget="hasBudget"
      @export="onExport"
      @add="onOpenAdd"
      @create-budget="budgetDialogOpen = true"
    />

    <section v-if="hasBudget" class="content">
      <BudgetSummaryCards
        :currency="currency"
        :totalBudget="summary.totalBudget"
        :totalSpent="summary.totalSpent"
        :remaining="summary.remaining"
        :spentPercent="summary.spentPercent"
      />
      <BudgetCategoryList
        :title="t('budget.categories')"
        :viewAllLabel="t('common.viewAll')"
        :currency="currency"
        :categories="categories"
        @delete-expense="onDeleteExpense"
      />
    </section>

    <div v-else class="empty-card">
      <div class="empty-icon">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <!-- A wallet, not a dollar sign: budgets here are in denars. -->
          <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" /><path d="M21 9h-5a3 3 0 0 0 0 6h5V9z" /><circle cx="16" cy="12" r="0.5" />
        </svg>
      </div>
      <h3 class="empty-title">{{ t('budget.emptyTitle') }}</h3>
      <p class="empty-sub">{{ t('budget.emptyMessage') }}</p>
      <ButtonMain variant="main" @click="budgetDialogOpen = true">
        {{ t('budget.createBudget') }}
      </ButtonMain>
    </div>

    <AddBudgetDialog
      :open="budgetDialogOpen"
      :currency="currency"
      @close="budgetDialogOpen = false"
      @save="onCreateBudget"
    />

    <AddExpenseDialog
      v-model:open="addDialogOpen"
      :title="t('budget.addExpense')"
      :cancelLabel="t('common.cancel')"
      :saveLabel="t('common.save')"
      :currency="currency"
      :categories="allCategories"
      @save="onCreateExpense"
    />
  </div>
</template>

<script setup>
import { confirmDialog } from '@/composables/useConfirm'
import PageHeader from '@/components/ui/PageHeader.vue'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import { computed, ref, onMounted } from "vue";
import { useI18n } from "vue-i18n";

import BudgetHeader from "@/components/dashboard/budget/BudgetHeader.vue";
import BudgetSummaryCards from "@/components/dashboard/budget/BudgetSummaryCards.vue";
import BudgetCategoryList from "@/components/dashboard/budget/BudgetCategoryList.vue";
import AddExpenseDialog from "@/components/dashboard/budget/AddExpenseDialog.vue";
import AddBudgetDialog from "@/components/dashboard/budget/AddBudgetDialog.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";

import { useBudget } from "@/composables/useBudget";
import { exportBudgetToCsv } from "@/utils/budgetExport";

const { t } = useI18n();
const addDialogOpen = ref(false);
const budgetDialogOpen = ref(false);

// The budget covers the whole event, not a month; the subtitle used to name a
// fixed "October 2023".
const subtitle = computed(() => t("budget.subtitle"));

const { currency, summary, categories, allCategories, hasBudget, loadBudget, createBudget, createExpense, deleteExpense } = useBudget();

onMounted(loadBudget);

function onOpenAdd() {
  addDialogOpen.value = true;
}

async function onDeleteExpense(expense) {
  if (!(await confirmDialog(t("budget.confirmDeleteExpense", { name: expense.name }), { danger: true }))) return;
  await deleteExpense(expense.id);
}

async function onCreateBudget(payload) {
  await createBudget(payload);
  budgetDialogOpen.value = false;
}

async function onCreateExpense(payload) {
  await createExpense(payload);
  addDialogOpen.value = false;
}

function onExport() {
  exportBudgetToCsv({
    month: new Date().toISOString().slice(0, 7),
    currency: currency.value,
    summary: summary.value,
    categories: categories.value
  });
}
</script>

<style scoped>
.content {
  display: grid;
  gap: 20px;
}

.empty-card {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 48px 24px;
  text-align: center;
  display: grid;
  place-items: center;
  gap: 8px;
}

.empty-icon {
  color: var(--dash-light);
  margin-bottom: 8px;
}

.empty-title {
  font-family: var(--font-display);
  font-weight: 400;
  font-size: 18px;
  color: var(--dash-charcoal);
  margin: 0;
}

.empty-sub {
  font-size: 13px;
  color: var(--dash-muted);
  margin: 0 0 8px;
}
</style>
