<template>
  <DashboardTable>
    <template #head>
      <th>{{ title }}</th>
      <th>{{ t('budget.totalSpent') }}</th>
      <th>{{ t('budget.totalBudget') }}</th>
      <th>{{ t('budget.progress') }}</th>
      <th>{{ t('budget.remaining') }}</th>
    </template>

    <template #body>
      <BudgetCategoryRow
        v-for="c in categories"
        :key="c.id"
        :currency="currency"
        :code="c.code"
        :spent="c.spent"
      />

      <tr v-if="categories.length === 0">
        <td colspan="5" class="empty-cell">{{ t('budget.noExpenses') }}</td>
      </tr>

      <!--
        Each expense, so one entered wrong can be taken back out. Before this
        the list was totals only and "view all" led nowhere.
      -->
      <template v-if="showAll">
        <tr v-for="e in expenses" :key="e.id" class="expense-row" data-testid="budget-expense">
          <td class="expense-name">
            {{ e.name }}
            <span class="expense-cat">{{ t(`budget.categoryNames.${e.category}`) }}</span>
          </td>
          <td class="money-cell">{{ money(e.amount) }}</td>
          <td colspan="2" class="expense-date">{{ e.dueDate ? date(e.dueDate) : '' }}</td>
          <td>
            <button class="remove-link" type="button" @click="$emit('deleteExpense', e)">
              {{ t('common.delete') }}
            </button>
          </td>
        </tr>
      </template>
    </template>

    <template v-if="categories.length > 0" #footer>
      <button class="view-all-link" type="button" :aria-expanded="showAll" @click="showAll = !showAll">
        {{ showAll ? t('budget.hideExpenses') : viewAllLabel }}
      </button>
    </template>
  </DashboardTable>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { formatLocalDate } from "@/utils/localeDate";
import DashboardTable from "@/components/dashboard/DashboardTable.vue";
import BudgetCategoryRow from "./BudgetCategoryRow.vue";

const { t, locale } = useI18n();

const showAll = ref(false);

const props = defineProps({
  title: { type: String, required: true },
  viewAllLabel: { type: String, required: true },
  currency: { type: String, default: "EUR" },
  categories: { type: Array, default: () => [] }
});

defineEmits(["deleteExpense"]);

const expenses = computed(() => props.categories.flatMap((c) =>
  (c.expenses || []).map((e) => ({ ...e, category: e.category || c.code }))));

function money(v) {
  try { return new Intl.NumberFormat(locale.value, { style: "currency", currency: props.currency, maximumFractionDigits: 0 }).format(Number(v) || 0); }
  catch { return `${v || 0} ${props.currency}`; }
}

function date(iso) {
  try { return formatLocalDate(iso, locale.value, { dateStyle: "medium" }); }
  catch { return ""; }
}
</script>

<style scoped>
.empty-cell {
  text-align: center;
  padding: 32px 24px !important;
  color: var(--dash-muted);
  font-size: 13px;
}

.view-all-link {
  border: 0;
  background: transparent;
  color: var(--dash-sage);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.15s;
  padding: 0;
}

.expense-name { font-size: 13px; color: var(--dash-charcoal); }
.expense-cat { display: block; font-size: 11px; color: var(--dash-muted); }
.expense-date { font-size: 12px; color: var(--dash-muted); }
.money-cell { font-variant-numeric: tabular-nums; }
.remove-link {
  border: 0;
  background: transparent;
  color: #9a5e56;
  font-size: 12px;
  cursor: pointer;
  padding: 0;
}

.view-all-link:hover {
  color: var(--dash-sage-dark);
}
</style>
