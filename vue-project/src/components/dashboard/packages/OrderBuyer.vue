<template>
  <section v-if="order" class="order-buyer" data-testid="order-buyer">
    <h3>{{ t("agencyProfile.order.title") }}</h3>
    <template v-if="order.buyer">
      <b>{{ order.buyer.companyName }}</b>
      <span>{{ order.buyer.address }}, {{ order.buyer.city }}</span>
      <span>{{ t("vendorPlan.taxId") }}: {{ order.buyer.taxId }}</span>
    </template>
    <p v-else>{{ t(order.mayEdit ? "agencyProfile.order.missing" : "agencyProfile.order.missingMember") }}</p>
    <router-link v-if="order.mayEdit" :to="{ path: `/${locale}/agency/settings`, query: { tab: 'profile' } }">
      {{ t(order.buyer ? "agencyProfile.order.change" : "agencyProfile.order.fill") }}
    </router-link>
  </section>
</template>

<script setup>
/** Whom an agency's order will be made out to, before it is paid (AG-47). Nothing for a couple. */
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { agencyProfileService } from "@/services/agencyProfile.service";

const props = defineProps({ eventId: { type: String, default: "" } });
const { t, locale } = useI18n();
const order = ref(null);

watch(() => props.eventId, async (id) => {
  order.value = null;
  if (!id) return;
  // Without it the order goes on; the invoice then has no company on it.
  const found = await agencyProfileService.orderBuyer(id).catch(() => null);
  if (id === props.eventId) order.value = found && typeof found === "object" && "mayEdit" in found ? found : null;
}, { immediate: true });
</script>

<style scoped>
.order-buyer { display: grid; gap: 4px; width: 100%; padding: 12px 0; overflow-wrap: anywhere; }
.order-buyer h3, .order-buyer p { margin: 0; }
.order-buyer h3 { font-size: 16px; }
.order-buyer a { justify-self: start; display: inline-flex; align-items: center; min-height: 44px; color: var(--ivy); font-weight: 600; }
</style>
