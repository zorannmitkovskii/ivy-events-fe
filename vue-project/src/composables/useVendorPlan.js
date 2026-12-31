import { onAccountChange } from "@/services/accountState";
import { computed, ref } from "vue";
import { unwrapPlan, vendorPlanService } from "@/services/vendorPlan.service";

/**
 * TD-12: the vendor's plan, loaded once and shared by the portal's banner and
 * the "Plan and payment" page. A member without `vendor:settings` gets 403:
 * the plan then stays null and nothing about it is drawn.
 */
const plan = ref(null);
const loading = ref(false);
let inFlight = null;

const DAY = 24 * 60 * 60 * 1000;

/** Whole days from now to `iso`, rounded up; null without a date. */
export function daysUntil(iso, now = Date.now()) {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - now) / DAY);
}

/**
 * Which banner the portal shows: `ending` (7 days or less left), `grace`,
 * `hidden`, or null.
 */
export function bannerFor(p, now = Date.now()) {
  if (!p?.status) return null;
  if (p.status === "HIDDEN") return "hidden";
  if (p.status === "GRACE") return "grace";
  if (p.status === "FREE_PERIOD" || p.status === "ACTIVE") {
    const days = daysUntil(p.paidUntil, now);
    return days !== null && days <= 7 ? "ending" : null;
  }
  return null;
}

export function useVendorPlan() {
  function load({ force = false } = {}) {
    if (inFlight && !force) return inFlight;
    loading.value = true;
    inFlight = vendorPlanService
      .plan()
      .then((res) => {
        plan.value = unwrapPlan(res);
        return plan.value;
      })
      .catch(() => {
        plan.value = null;
        return null;
      })
      .finally(() => {
        loading.value = false;
      });
    return inFlight;
  }

  function reset() {
    plan.value = null;
    inFlight = null;
  }

  const banner = computed(() => bannerFor(plan.value));

  return { plan, loading, load, reset, banner };
}

onAccountChange(() => useVendorPlan().reset());
