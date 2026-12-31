import i18n from '@/i18n';
import { ref, computed } from "vue";
import { budgetsService } from "@/services/budgets.service";
import { eventsService } from "@/services/events.service";
import { onboardingStore } from "@/store/onboarding.store";
import { checkDraftLimit } from "@/utils/draftLimits";
import { BUDGET_CATEGORIES } from "@/enums/BudgetCategory";

export function useBudget() {
  const currency = ref("MKD");
  const budgetId = ref(null);

  const summary = ref({
    totalBudget: 0,
    totalSpent: 0,
    remaining: 0,
    spentPercent: 0
  });

  const categories = ref([]);
  /** Not read is not "no budget yet": that would offer to make a second one. */
  const loadFailed = ref(false);

  async function loadBudget() {
    const eventId = onboardingStore.eventId;
    if (!eventId) return;

    loadFailed.value = false;
    try {
      const data = await budgetsService.list(eventId);
      // /budgets/summary returns a single object (or an array for legacy compat)
      const budget = Array.isArray(data) ? data[0] : data;
      if (!budget) {
        // No budget yet: it starts in the currency the event was made in (AG-46).
        const event = await eventsService.getById(eventId);
        currency.value = event?.currency || "MKD";
        return;
      }
      budgetId.value = budget.id;
      currency.value = budget.currency || "MKD";

      const totalBudget = Number(budget.amount || 0);
      const remaining = Number(budget.remainAmount || 0);
      const totalSpent = totalBudget - remaining;

      summary.value.totalBudget = totalBudget;
      summary.value.totalSpent = totalSpent;
      summary.value.remaining = remaining;
      summary.value.spentPercent = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;

      categories.value = (budget.expensesByCategory || []).map(cat => {
        const spent = Number(cat.totalAmount || 0);
        return {
          id: cat.category,
          code: cat.category,
          spent,
          percent: totalBudget > 0 ? Math.round((spent / totalBudget) * 100) : 0,
          expenses: cat.expenses || [],
        };
      });
    } catch (e) {
      console.warn("[useBudget] failed to load", e);
      loadFailed.value = true;
    }
  }

  async function createExpense(payload) {
    const totalExpenses = categories.value.reduce((sum, c) => sum + (c.expenses?.length || 0), 0);
    const limitHit = checkDraftLimit("budgetItems", totalExpenses);
    if (limitHit) {
      throw new Error(i18n.global.t("errors.draftLimit.budget", { n: limitHit.limit }));
    }
    await budgetsService.createExpense({
      budgetId: budgetId.value,
      category: payload.category,
      name: payload.merchant,
      description: payload.note || null,
      amount: payload.amount,
      dueDate: payload.date || null,
      paymentStatus: null,
      paymentMethod: null,
      receiptUrl: null,
    });

    await loadBudget();
  }

  async function deleteExpense(expenseId) {
    await budgetsService.removeExpense(expenseId);
    await loadBudget();
  }

  const hasBudget = computed(() => !!budgetId.value);

  async function createBudget(payload) {
    const eventId = onboardingStore.eventId;
    const data = await budgetsService.create({
      name: payload.name,
      description: payload.description || null,
      amount: payload.amount,
      currency: payload.currency || "MKD",
      eventId,
    });
    budgetId.value = data?.id || data?.budgetId || null;
    await loadBudget();
  }

  // Codes only: the view names them in the page's language
  // (budget.categoryNames). They used to reach the page as English words.
  const allCategories = BUDGET_CATEGORIES.map(c => ({ id: c, code: c }));

  return { currency, loadFailed, summary, categories, allCategories, budgetId, hasBudget, loadBudget, createBudget, createExpense, deleteExpense };
}
