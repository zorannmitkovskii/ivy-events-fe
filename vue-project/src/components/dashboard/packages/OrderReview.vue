<template>
  <BaseModal :open="open" :title="t('orderReview.title')" @close="$emit('close')">
    <dl class="order-review" data-testid="order-review">
      <div><dt>{{ t('orderReview.event') }}</dt><dd>{{ eventName || '—' }}</dd></div>
      <div>
        <dt>{{ t('orderReview.items') }}</dt>
        <dd><span v-for="item in items" :key="item.id" class="line"><span>{{ item.name }}</span><span>{{ money(item.price, item.currency) }}</span></span></dd>
      </div>
      <div>
        <dt>{{ t('orderReview.buyer') }}</dt>
        <dd v-if="buyer"><b>{{ buyer.companyName }}</b>, {{ t('vendorPlan.taxId') }} {{ buyer.taxId }}</dd>
        <dd v-else>{{ t('orderReview.noBuyer') }}</dd>
      </div>
      <div>
        <dt>{{ t('orderReview.period') }}</dt>
        <dd>{{ gallery ? t('orderReview.gallery', { upload: gallery.upload, access: gallery.access }) : t('orderReview.forEvent') }}</dd>
      </div>
      <div><dt>{{ t('orderReview.method') }}</dt><dd data-testid="review-method">{{ t(`orderReview.${method}`) }}</dd></div>
      <div class="sum">
        <dt>{{ t('orderReview.total') }}</dt>
        <dd><b data-testid="review-total">{{ money(total, currency) }}</b><small v-if="regular > total">{{ t('orderReview.regular', { amount: money(regular, currency) }) }}</small></dd>
      </div>
    </dl>
    <p class="after">{{ t('orderReview.after') }}</p>
    <template #footer>
      <ButtonMain variant="outline" type="button" data-testid="review-cancel" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="button" data-testid="review-confirm" @click="$emit('confirm')">{{ t(method === 'CARD' ? 'vendorPlan.payCard' : 'vendorPlan.payBank') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** What an agency is about to pay, for which event and on whose name, before anything is started (AG-16). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { agencyProfileService } from '@/services/agencyProfile.service'

const props = defineProps({
  open: { type: Boolean, default: false },
  eventId: { type: String, default: '' },
  eventName: { type: String, default: '' },
  items: { type: Array, default: () => [] },
  gallery: { type: Object, default: null },
  /** CARD or INVOICE */
  method: { type: String, default: 'CARD' },
  total: { type: Number, default: 0 },
  /** What it costs without a discount. */
  regular: { type: Number, default: 0 },
  currency: { type: String, default: 'MKD' },
  money: { type: Function, required: true },
})
defineEmits(['close', 'confirm'])
const { t } = useI18n()
const buyer = ref(null)

// Asked every time: the company may have been entered since the page was opened.
watch(() => props.open, async (open) => {
  if (!open) return
  buyer.value = (await agencyProfileService.orderBuyer(props.eventId).catch(() => null))?.buyer || null
})
</script>

<style scoped>
.order-review { display: grid; gap: 12px; margin: 0; }
.order-review > div { display: grid; gap: 2px; }
.order-review dt { color: var(--ink-3); font-size: 14px; }
.order-review dd { margin: 0; overflow-wrap: anywhere; }
.line { display: flex; justify-content: space-between; gap: 12px; }
.line span:last-child { white-space: nowrap; }
.sum { padding-top: 12px; border-top: 1px solid var(--line); }
.sum b { font-size: 20px; }
.sum small { display: block; color: var(--ink-3); }
.after { margin: 14px 0 0; color: var(--ink-3); }
</style>
