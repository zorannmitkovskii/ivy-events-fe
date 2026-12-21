import { onMounted, ref } from "vue";
import { packageService } from "@/services/package.service";
import { formatMoney, DEFAULT_CURRENCY } from "@/utils/agencyFormat";

/** The cheapest invitation package, or null when none has a price. */
export function lowestPrice(packages) {
  const priced = (packages || [])
    .map((p) => ({ amount: Number(p.currentPrice ?? p.price), currency: p.currency || DEFAULT_CURRENCY }))
    .filter((p) => Number.isFinite(p.amount) && p.amount > 0);
  return priced.length ? priced.reduce((a, b) => (b.amount < a.amount ? b : a)) : null;
}

/**
 * "From" price of publishing, as text. Empty while loading and when it could
 * not be read: the step works without it, and a guessed price is worse than none.
 */
export function usePublishPrice(locale) {
  const from = ref("");
  onMounted(async () => {
    try {
      const res = await packageService.listByCategory("WEDDING");
      const best = lowestPrice(Array.isArray(res) ? res : res?.data);
      if (best) from.value = formatMoney(best.amount, best.currency, locale.value);
    } catch {
      from.value = "";
    }
  });
  return from;
}
