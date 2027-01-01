import { ref, watch } from "vue";
import { hasRole } from "@/services/auth.service";
import { eventInvoiceService } from "@/services/agencyPlan.service";

/**
 * Paying for an event's package by invoice (AG-18): whether it is offered here,
 * and the invoice that was sent and is not paid yet. Nothing for a couple.
 *
 * @param {() => string} eventId
 */
export function useEventInvoice(eventId) {
  const offered = ref(false);
  const waiting = ref(null);

  async function load() {
    const id = eventId();
    offered.value = false;
    waiting.value = null;
    if (!id || !(hasRole("AGENCY") || hasRole("AGENCY_MEMBER"))) return;
    // Without an answer the page stands with the card alone.
    const state = await eventInvoiceService.state(id).catch(() => null);
    if (id !== eventId()) return;
    offered.value = state?.offered === true;
    waiting.value = state?.waiting?.reference ? state.waiting : null;
  }

  watch(eventId, load, { immediate: true });

  async function start(order) {
    waiting.value = await eventInvoiceService.start(eventId(), order);
  }

  async function cancel() {
    await eventInvoiceService.cancel(eventId());
    waiting.value = null;
  }

  return { offered, waiting, load, start, cancel };
}
