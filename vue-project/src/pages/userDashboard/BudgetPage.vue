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
      :planLabel="t('budget.changePlan')"
      :hasBudget="hasBudget"
      @export="exportBudgetToCsv({ currency, budget, t })"
      @add="openItem(null)"
      @plan="budgetDialogOpen = true"
    />

    <div v-if="loadFailed" class="empty-card" role="alert" data-testid="budget-load-failed">
      <p class="empty-sub">{{ t('budget.loadFailed') }}</p>
      <ButtonMain variant="main" @click="loadBudget">{{ t('directory.retry') }}</ButtonMain>
    </div>

    <section v-else-if="hasBudget" class="content">
      <BudgetSummaryCards :currency="currency" :budget="budget" />
      <p v-if="actionError" class="action-error" role="alert">{{ actionError }}</p>
      <BudgetItems
        :budget="budget" :currency="currency" :may-edit="mayEdit"
        @pay="paying = $event" @edit="openItem" @remove="onRemove" @take-back="onTakeBack"
      />
      <p class="apart">{{ t('budget.notIvy') }}</p>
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
      :budget="hasBudget ? budget : null"
      :currency="currency"
      :failure="saveError"
      :saving="saving"
      @close="budgetDialogOpen = false"
      @save="(payload) => keep(() => saveBudget(payload), () => { budgetDialogOpen = false })"
    />
    <BudgetItemDialog
      :open="itemOpen" :item="editing" :currency="currency" :people="people" :failure="saveError" :saving="saving"
      @close="itemOpen = false"
      @save="(item, paid) => keep(() => saveItem(editing?.id, item, paid), () => { itemOpen = false })"
    />
    <BudgetPayDialog
      :item="paying" :currency="currency" :failure="saveError" :saving="saving"
      @close="paying = null"
      @save="(payment) => keep(() => pay(paying.id, payment), () => { paying = null })"
    />
  </div>
</template>

<script setup>
import { confirmDialog } from '@/composables/useConfirm'
import PageHeader from '@/components/ui/PageHeader.vue'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import { computed, ref, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import BudgetHeader from "@/components/dashboard/budget/BudgetHeader.vue";
import BudgetSummaryCards from "@/components/dashboard/budget/BudgetSummaryCards.vue";
import BudgetItems from "@/components/dashboard/budget/BudgetItems.vue";
import BudgetItemDialog from "@/components/dashboard/budget/BudgetItemDialog.vue";
import BudgetPayDialog from "@/components/dashboard/budget/BudgetPayDialog.vue";
import AddBudgetDialog from "@/components/dashboard/budget/AddBudgetDialog.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { getErrorMessage } from "@/services/apiError";
import { hasRole } from "@/services/auth.service";
import { taskBoardService } from "@/services/taskBoard.service";
import { onboardingStore } from "@/store/onboarding.store";
import { managementLocked } from "@/store/eventPackages.store";
import { useBudget } from "@/composables/useBudget";
import { exportBudgetToCsv } from "@/utils/budgetExport";

const { t } = useI18n();

// The budget covers the whole event, not a month; the subtitle used to name a
// fixed "October 2023".
const subtitle = computed(() => t("budget.subtitle"));
const { currency, budget, loadFailed, hasBudget, loadBudget, saveBudget, saveItem, removeItem, pay, takeBack } = useBudget();
onMounted(loadBudget);

const budgetDialogOpen = ref(false);
const itemOpen = ref(false);
const editing = ref(null);
const paying = ref(null);
const saving = ref(false);
const saveError = ref("");
const actionError = ref("");
const mayEdit = computed(() => !managementLocked());
watch([itemOpen, budgetDialogOpen, paying], () => { saveError.value = ""; });

/** The agency's team, and whoever is already named on an item. */
const team = ref([]);
const people = computed(() => [...new Set([...team.value, ...(budget.value?.items ?? []).map((item) => item.responsible)].filter(Boolean))]);
async function openItem(item) {
  editing.value = item;
  itemOpen.value = true;
  if (team.value.length || !(hasRole("AGENCY") || hasRole("AGENCY_MEMBER"))) return;
  // Only suggestions: without them a name is still typed.
  const answer = await taskBoardService.assignable(onboardingStore.eventId).catch(() => null);
  team.value = (answer?.data?.data ?? answer?.data ?? []).map((person) => person.name).filter(Boolean);
}

/** The dialog stays open with what was typed until the server has it. */
async function keep(action, done) {
  if (saving.value) return;
  saving.value = true;
  saveError.value = "";
  try {
    await action();
    done();
  } catch (e) {
    saveError.value = getErrorMessage(e);
  } finally {
    saving.value = false;
  }
}

async function afterAsking(question, action) {
  if (!(await confirmDialog(question, { danger: true }))) return;
  actionError.value = "";
  try {
    await action();
  } catch (e) {
    actionError.value = getErrorMessage(e);
  }
}
const onRemove = (item) => afterAsking(t("budget.confirmDeleteExpense", { name: item.name }), () => removeItem(item.id));
const onTakeBack = (item, payment) => afterAsking(t("budget.confirmTakeBack", { name: item.name }), () => takeBack(item.id, payment.id));
</script>

<style scoped>
.content {
  display: grid;
  gap: 20px;
}

.apart { margin: 0; font-size: 14px; opacity: 0.8; }
.action-error { margin: 0; color: var(--rose-ink, #a4312a); font-weight: 600; }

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
