<template>
  <BaseModal :open="Boolean(payment)" side :title="payment ? money(payment.amount, payment.currency) : ''" @close="emit('close')">
    <div v-if="payment" class="payment" data-testid="payment-details">
      <StatusPill :tone="paymentTone(payment.status)" :label="t(`adminPayments.statuses.${payment.status || 'PENDING'}`)" />

      <dl class="facts">
        <div><dt>{{ t('adminPayments.package') }}</dt><dd>{{ product }}</dd></div>
        <div v-if="payment.eventName"><dt>{{ t('adminPayments.awaiting.event') }}</dt><dd>{{ payment.eventName }}</dd></div>
        <div><dt>{{ t('adminPayments.customer') }}</dt><dd>{{ payment.customerEmail || '—' }}</dd></div>
        <div><dt>{{ t('adminPayments.when') }}</dt><dd>{{ payment.createdAt ? when(payment.createdAt) : '—' }}</dd></div>
        <div><dt>{{ t('adminPayments.paidAt') }}</dt><dd>{{ payment.paidAt ? when(payment.paidAt) : '—' }}</dd></div>
        <div><dt>{{ t('adminPayments.orderRef') }}</dt><dd><code>{{ payment.providerOrderRef || '—' }}</code></dd></div>
        <div>
          <dt>{{ t('adminPayments.cpayRef') }}</dt>
          <dd v-if="missing" :class="{ 'to-check': missing === 'check' }" data-testid="cpay-ref-missing">{{ t(`adminPayments.noReference.${missing}`) }}</dd>
          <dd v-else><code data-testid="cpay-ref">{{ payment.providerTransactionRef || '—' }}</code></dd>
        </div>
      </dl>
    </div>

    <template v-if="payment && canRefund(payment)" #footer>
      <button type="button" class="facts-action" :data-testid="`any-refund-${payment.providerOrderRef}`" @click="emit('refund', payment)">{{ t('adminPayments.refunds.record') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** One payment beside the list it was opened from: what it was for, and both references. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import { useAdminNames } from '@/composables/useAdminNames'
import { useMoney } from '@/composables/useMoney'
import { missingReference } from '@/utils/paymentReconciliation'
import { canRefund, paymentTone } from '@/utils/adminPayments'

const props = defineProps({ payment: { type: Object, default: null } })
const emit = defineEmits(['close', 'refund'])

const { t } = useI18n()
const { packageName, packageNames, moment: when } = useAdminNames()
const { money } = useMoney()

const missing = computed(() => missingReference(props.payment))
const product = computed(() => (props.payment.bought?.length ? packageNames(props.payment.bought) : packageName(props.payment.packageType)))
</script>

<style scoped>
.payment { display: grid; gap: 16px; justify-items: start; }
.to-check { color: var(--error); font-weight: 600; }
</style>
