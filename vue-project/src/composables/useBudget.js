import i18n from '@/i18n';
import { ref, computed } from "vue";
import { budgetsService } from "@/services/budgets.service";
import { eventsService } from "@/services/events.service";
import { onboardingStore } from "@/store/onboarding.store";
import { checkDraftLimit } from "@/utils/draftLimits";

/** An event's budget: the sums are the server's, never added up here (AG-91). */
export function useBudget() {
  const currency = ref("MKD");
  const budget = ref(null);
  /** Not read is not "no budget yet": that would offer to make a second one. */
  const loadFailed = ref(false);
  const hasBudget = computed(() => !!budget.value?.budgetId);

  function show(answer) {
    budget.value = answer;
    if (answer?.currency) currency.value = answer.currency;
  }

  async function loadBudget() {
    const eventId = onboardingStore.eventId;
    if (!eventId) return;
    loadFailed.value = false;
    try {
      const answer = await budgetsService.overview(eventId);
      if (onboardingStore.eventId !== eventId) return;
      show(answer);
      if (!hasBudget.value) {
        // No budget yet: it starts in the currency the event was made in (AG-46).
        const event = await eventsService.getById(eventId);
        currency.value = event?.currency || "MKD";
      }
    } catch (e) {
      console.warn("[useBudget] failed to load", e);
      loadFailed.value = true;
    }
  }

  async function saveBudget(payload) {
    if (hasBudget.value) await budgetsService.update(budget.value.budgetId, payload);
    else await budgetsService.create({ ...payload, eventId: onboardingStore.eventId });
    await loadBudget();
  }

  async function saveItem(id, item, paid) {
    if (!id) {
      const limitHit = checkDraftLimit("budgetItems", budget.value?.items?.length || 0);
      if (limitHit) throw new Error(i18n.global.t("errors.draftLimit.budget", { n: limitHit.limit }));
    }
    show(await (id ? budgetsService.changeItem(id, item) : budgetsService.addItem(budget.value.budgetId, item, paid)));
  }

  const removeItem = async (id) => show(await budgetsService.removeItem(id));
  const pay = async (id, payment) => show(await budgetsService.pay(id, payment));
  const takeBack = async (id, paymentId) => show(await budgetsService.takeBack(id, paymentId));

  return { currency, budget, loadFailed, hasBudget, loadBudget, saveBudget, saveItem, removeItem, pay, takeBack };
}
