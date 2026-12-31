<template>
  <section aria-labelledby="refunds-title">
    <h2 id="refunds-title" class="sr-only">{{ t('adminPayments.refundsFilter') }}</h2>
    <p class="muted intro">{{ t('adminPayments.refunds.intro') }}</p>
    <p ref="noticeRef" class="notice" :class="{ 'notice--empty': !notice }" role="status" tabindex="-1" data-testid="refund-notice">{{ notice }}</p>

    <p v-if="loading" class="empty">{{ t('common.loading') }}</p>
    <div v-else-if="error" class="empty" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="act" @click="load">{{ t('guests.retry') }}</button>
    </div>
    <p v-else-if="!rows.length" class="empty" data-testid="refunds-empty">{{ t('adminPayments.refunds.empty') }}</p>

    <div v-else class="card tbl-card">
      <table class="tbl" data-testid="refunds-table">
        <caption class="sr-only">{{ t('adminPayments.refundsFilter') }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ t('adminPayments.awaiting.reference') }}</th>
            <th scope="col">{{ t('adminPayments.cpayRef') }}</th>
            <th scope="col">{{ t('adminPayments.awaiting.amount') }}</th>
            <th scope="col">{{ t('adminPayments.awaiting.packages') }}</th>
            <th scope="col">{{ t('adminPayments.awaiting.event') }}</th>
            <th scope="col">{{ t('adminPayments.awaiting.customer') }}</th>
            <th scope="col">{{ t('adminPayments.paidAt') }}</th>
            <th scope="col">{{ t('adminPayments.awaiting.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id" :data-testid="`refund-row-${row.reference}`">
            <td><code>{{ row.reference || '—' }}</code></td>
            <td><code>{{ row.providerTransactionRef || '—' }}</code></td>
            <td class="nowrap">{{ money(row.amount, row.currency) }}</td>
            <td>{{ packageNames(row.packageTypes) }}</td>
            <td>{{ row.eventName || t('adminPayments.awaiting.noEvent') }}</td>
            <td>{{ row.customerEmail || '—' }}</td>
            <td class="nowrap">{{ moment(row.paidAt) }}</td>
            <td>
              <button type="button" class="act" :data-testid="`refund-${row.reference}`" @click="open(row)">
                {{ t('adminPayments.refunds.record') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="pages > 1" class="pager">
      <button type="button" :disabled="page === 0" @click="go(page - 1)">{{ t('adminPayments.previous') }}</button>
      <span>{{ t('adminPayments.pageOf', { page: page + 1, pages }) }}</span>
      <button type="button" :disabled="page + 1 >= pages" @click="go(page + 1)">{{ t('adminPayments.next') }}</button>
    </div>

    <BaseModal :open="!!current" :title="t('adminPayments.refunds.dialogTitle')" @close="close">
      <form v-if="current" id="refund-form" class="form" novalidate @submit.prevent="submit">
        <p>{{ t('adminPayments.awaiting.dialog.summary', { ref: current.reference, amount: money(current.amount, current.currency) }) }}</p>
        <p class="warning">{{ t('adminPayments.refunds.warning') }}</p>
        <div v-for="field in FIELDS" :key="field.name" class="field">
          <label :for="`refund-${field.name}`">{{ t(field.label) }}</label>
          <input
            :id="`refund-${field.name}`"
            v-model="form[field.name]"
            :type="field.type"
            :maxlength="field.max"
            :min="field.type === 'number' ? 0.01 : undefined"
            :step="field.type === 'number' ? 0.01 : undefined"
            autocomplete="off"
            required
            :aria-invalid="invalid[field.name] ? 'true' : 'false'"
            :aria-describedby="invalid[field.name] ? `refund-${field.name}-error` : undefined"
          >
          <small v-if="invalid[field.name]" :id="`refund-${field.name}-error`" class="field-error">{{ invalid[field.name] }}</small>
        </div>
        <p v-if="saveError" class="field-error" role="alert" data-testid="refund-error">{{ saveError }}</p>
      </form>
      <template #footer>
        <button type="button" class="act" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
        <button type="submit" form="refund-form" class="act act--main" :disabled="saving" data-testid="refund-confirm">
          {{ saving ? t('adminPayments.awaiting.dialog.saving') : t('adminPayments.refunds.record') }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
import { useAdminNames } from '@/composables/useAdminNames'
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { paymentsService } from '@/services/payments.service'
import { getErrorMessage } from '@/services/apiError'

/**
 * Payments the bank took twice for the same package. The refund itself is made
 * in the CPay merchant portal; here an admin records that it was.
 */
const PAGE_SIZE = 25
const FIELDS = [
  { name: 'amount', type: 'number', label: 'adminPayments.refunds.amount' },
  { name: 'providerReference', type: 'text', max: 100, label: 'adminPayments.refunds.reference' },
  { name: 'note', type: 'text', max: 1000, label: 'adminPayments.awaiting.dialog.note' },
]

const { t, locale } = useI18n()
const { moment, packageNames } = useAdminNames()
const rows = ref([])
const total = ref(0)
const page = ref(0)
const loading = ref(true)
const error = ref('')
const notice = ref('')
const noticeRef = ref(null)
const current = ref(null)
const form = reactive({ amount: '', providerReference: '', note: '' })
const invalid = reactive({ amount: '', providerReference: '', note: '' })
const saving = ref(false)
const saveError = ref('')
const pages = computed(() => Math.ceil(total.value / PAGE_SIZE) || 1)

onMounted(load)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const response = await paymentsService.refundsNeeded({ page: page.value, size: PAGE_SIZE })
    const body = response?.data ?? response ?? {}
    rows.value = body.content ?? []
    total.value = body.totalElements ?? rows.value.length
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

function go(next) {
  page.value = next
  load()
}

function open(row) {
  Object.assign(form, { amount: row.amountToRefund ?? row.amount, providerReference: '', note: '' })
  Object.assign(invalid, { amount: '', providerReference: '', note: '' })
  saveError.value = ''
  current.value = row
}

function close() {
  if (!saving.value) current.value = null
}

async function submit() {
  if (saving.value) return
  const row = current.value
  const amount = Number(form.amount)
  invalid.amount = amount > 0 && amount <= row.amount ? '' : t('adminPayments.refunds.amountInvalid', { max: money(row.amount, row.currency) })
  for (const name of ['providerReference', 'note']) {
    invalid[name] = form[name].trim() ? '' : t('adminPayments.awaiting.dialog.required')
  }
  const wrong = FIELDS.find((field) => invalid[field.name])
  if (wrong) {
    await nextTick()
    document.getElementById(`refund-${wrong.name}`)?.focus()
    return
  }
  saving.value = true
  saveError.value = ''
  try {
    await paymentsService.markRefunded(row.id, { amount, providerReference: form.providerReference.trim(), note: form.note.trim() })
    notice.value = t('adminPayments.refunds.done', { ref: row.reference })
  } catch (failure) {
    if (failure?.status !== 409) {
      saveError.value = getErrorMessage(failure)
      saving.value = false
      return
    }
    notice.value = t('adminPayments.awaiting.conflict')
  }
  saving.value = false
  current.value = null
  // The last row of the last page is gone: do not stay on an empty page.
  if (rows.value.length === 1 && page.value > 0) page.value -= 1
  await load()
  await nextTick()
  noticeRef.value?.focus()
}

function money(amount, currency) {
  if (amount == null) return '—'
  return new Intl.NumberFormat(locale.value, { style: 'currency', currency: currency || 'MKD', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(amount)
}
</script>

<style scoped>
.card.tbl-card { padding: 0; overflow-x: auto; }
.intro { margin: 4px 0 12px; }
.nowrap { white-space: nowrap; }
.notice { margin: 8px 0; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); }
.notice--empty { margin: 0; padding: 0; border: 0; }
.act { min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); }
.act--main { border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy); }
.act:disabled { opacity: 0.6; }
.act:focus-visible, .notice:focus-visible, .field input:focus-visible { outline: 2px solid var(--ivy); outline-offset: 2px; }
.form { display: grid; gap: 12px; }
.form p { margin: 0; }
.warning { padding: 10px 12px; border-radius: 10px; background: var(--gold-soft, #f6ecd4); color: var(--ink, #142019); }
.field { display: grid; gap: 4px; }
.field label { font-weight: 600; }
.field input { min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; }
.field-error { color: #a4312a; }
</style>
