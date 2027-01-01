<template>
  <BaseModal :open="Boolean(payment)" side :title="payment ? money(payment.amount, payment.currency) : ''" @close="emit('close')">
    <div v-if="payment" class="payment" data-testid="payment-details">
      <StatusPill :tone="paymentTone(payment.status)" :label="t(`adminPayments.statuses.${payment.status || 'PENDING'}`)" />

      <dl class="facts">
        <div><dt>{{ t('adminPayments.package') }}</dt><dd>{{ product }}</dd></div>
        <div v-if="payment.eventName"><dt>{{ t('adminPayments.awaiting.event') }}</dt><dd>{{ payment.eventName }}</dd></div>
        <div><dt>{{ t('adminPayments.customer') }}</dt><dd>{{ payment.customerEmail || '—' }}</dd></div>
        <div v-if="payment.provider"><dt>{{ t(`${K}.channel`) }}</dt><dd>{{ t(`${K}.channels.${payment.provider}`) }}</dd></div>
        <div><dt>{{ t('adminPayments.when') }}</dt><dd>{{ payment.createdAt ? when(payment.createdAt) : '—' }}</dd></div>
        <div><dt>{{ t('adminPayments.paidAt') }}</dt><dd>{{ payment.paidAt ? when(payment.paidAt) : '—' }}</dd></div>
        <div>
          <dt>{{ t(`${K}.internalRef`) }}</dt>
          <dd v-if="payment.providerOrderRef" class="ref"><code>{{ payment.providerOrderRef }}</code><button type="button" class="facts-action" @click="copy(payment.providerOrderRef)">{{ t(`${K}.copy`) }}<span class="sr-only">: {{ t(`${K}.internalRef`) }}</span></button></dd>
          <dd v-else>{{ t(`${K}.noInternalRef`) }}</dd>
        </div>
        <div>
          <dt>{{ externalLabel }}</dt>
          <dd v-if="payment.providerTransactionRef" class="ref"><code data-testid="cpay-ref">{{ payment.providerTransactionRef }}</code><button type="button" class="facts-action" data-testid="copy-external" @click="copy(payment.providerTransactionRef)">{{ t(`${K}.copy`) }}<span class="sr-only">: {{ externalLabel }}</span></button></dd>
          <dd v-else :class="{ 'to-check': missing === 'check' }" data-testid="cpay-ref-missing">{{ missing ? t(`adminPayments.noReference.${missing}`) : t(`${K}.notPaidRef`) }}</dd>
        </div>
        <div v-if="history"><dt>{{ t(`${K}.activation`) }}</dt><dd :class="{ 'to-check': ['WAITING', 'DUPLICATE'].includes(history.activation) }" data-testid="activation">{{ t(`${K}.activations.${history.activation}`) }}</dd></div>
      </dl>
      <p class="copied" role="status" data-testid="copied">{{ copied }}</p>

      <section>
        <h4>{{ t(`${K}.history`) }}</h4>
        <p v-if="failed" role="alert">{{ t(`${K}.failed`) }} <button type="button" class="facts-action" @click="load">{{ t('adminTable.retry') }}</button></p>
        <p v-else-if="!history" role="status">{{ t('common.loading') }}</p>
        <template v-else>
          <p data-testid="counts">{{ t(`${K}.counts`, { attempts: history.attempts.length, paid: history.attempts.filter((one) => one.status === 'SUCCESS').length }) }}</p>
          <ol data-testid="timeline">
            <li v-for="(step, i) in history.timeline" :key="i" :class="`is-${paymentTone(step.to)}`">
              <b>{{ t(`${K}.attempt`, { n: step.attempt }) }}: {{ said(step) }}</b>
              <time :datetime="step.at">{{ when(step.at) }}</time>
            </li>
          </ol>
        </template>
      </section>
    </div>

    <template v-if="payment" #footer>
      <router-link class="facts-action" :to="{ name: 'admin.auditLog', query: { entityType: 'Payment', entityId: payment.id } }" data-testid="payment-audit">{{ t(`${K}.auditLink`) }}</router-link>
      <button v-if="canRefund(payment)" type="button" class="facts-action" :data-testid="`any-refund-${payment.providerOrderRef}`" @click="emit('refund', payment)">{{ t('adminPayments.refunds.record') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** One payment beside the list it was opened from: what it was for, both references, and every attempt for the same order (AUI-03). Only reads. */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import { useAdminNames } from '@/composables/useAdminNames'
import { useMoney } from '@/composables/useMoney'
import { paymentsService } from '@/services/payments.service'
import { canRefund, paymentTone } from '@/utils/adminPayments'
import { copyText } from '@/utils/copyText'
import { missingReference } from '@/utils/paymentReconciliation'

const props = defineProps({ payment: { type: Object, default: null } })
const emit = defineEmits(['close', 'refund'])

const K = 'adminPayments.details'
const { t, te } = useI18n()
const { packageName, packageNames, moment: when } = useAdminNames()
const { money } = useMoney()

const missing = computed(() => missingReference(props.payment))
const product = computed(() => (props.payment.bought?.length ? packageNames(props.payment.bought) : packageName(props.payment.packageType)))
const externalLabel = computed(() => t(`${K}.${props.payment.provider === 'BANK_TRANSFER' ? 'transferRef' : 'externalRef'}`))

const history = ref(null)
const failed = ref(false)
const copied = ref('')

async function load() {
  const id = props.payment?.id
  history.value = null
  failed.value = false
  copied.value = ''
  if (!id) return
  try {
    const answer = await paymentsService.history(id)
    if (id !== props.payment?.id) return
    const order = answer?.data ?? answer
    if (Array.isArray(order?.attempts)) history.value = order
    else failed.value = true
  } catch {
    if (id === props.payment?.id) failed.value = true
  }
}
watch(() => props.payment?.id, load, { immediate: true })

/** The reason in words where one was recorded, else what it became. */
function said(step) {
  const reason = `${K}.reasons.${step.reason}`
  if (step.reason && (te(reason) || te(reason, 'en'))) return t(reason)
  return step.from ? t(`adminPayments.statuses.${step.to}`) : t(`${K}.started`)
}

async function copy(reference) {
  copied.value = (await copyText(reference)) ? t(`${K}.copied`, { ref: reference }) : t(`${K}.copyFailed`)
}
</script>

<style scoped>
.payment { display: grid; gap: 16px; }
.payment > .pill { justify-self: start; }
.to-check { color: var(--error) !important; font-weight: 600; }
.ref { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
.copied { min-height: 20px; margin: 0; font-size: 14px; color: var(--ink-2); overflow-wrap: anywhere; }
h4 { margin: 0 0 6px; font-size: 16px; color: var(--ink); }
section p { margin: 0 0 12px; font-size: 14px; color: var(--ink-2); }
ol { margin: 0; padding: 0 0 0 16px; list-style: none; border-left: 2px solid var(--line-2); }
li { position: relative; padding-bottom: 14px; font-size: 15px; color: var(--ink); }
li:last-child { padding-bottom: 0; }
li::before { content: ''; position: absolute; left: -22px; top: 6px; width: 10px; height: 10px; border-radius: 50%; background: var(--ink-3); }
li.is-ok::before { background: var(--success); }
li.is-error::before { background: var(--error); }
li b { display: block; font-weight: 600; }
time { font-size: 13px; color: var(--ink-2); }
a.facts-action { display: inline-flex; align-items: center; text-decoration: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
