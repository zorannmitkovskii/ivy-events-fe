<template>
  <div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="done" class="ok" role="status">{{ t('corrections.done') }}</p>

    <section aria-labelledby="stuck-title" data-testid="stuck">
      <h2 id="stuck-title" class="title">{{ t('corrections.stuck') }}</h2>
      <p class="muted">{{ t('corrections.stuckIntro') }}</p>
      <p v-if="view && !view.activations.length" data-testid="stuck-empty">{{ t('corrections.stuckEmpty') }}</p>
      <ul v-else class="list">
        <li v-for="row in view?.activations" :key="row.paymentId" class="row">
          <div><strong class="name">{{ row.reference }}</strong> · {{ money(row.amount, row.currency) }}<small>{{ t(`corrections.kind.${row.kind}`) }} · {{ row.customerEmail || '—' }} · {{ moment(row.since) }}</small></div>
          <ButtonMain variant="main" type="button" :disabled="busy" @click="run(() => correctionsService.activate(row.paymentId))">{{ t('corrections.retry') }}</ButtonMain>
        </li>
      </ul>
    </section>

    <section class="next" aria-labelledby="receipts-title" data-testid="receipts">
      <h2 id="receipts-title" class="title">{{ t('corrections.receipts') }}</h2>
      <p class="muted">{{ t('corrections.receiptsIntro') }}</p>
      <ButtonMain variant="outline" type="button" data-testid="receipt-add" @click="open('add')">{{ t('corrections.add') }}</ButtonMain>
      <p v-if="view && !view.receipts.length">{{ t('corrections.receiptsEmpty') }}</p>
      <ul v-else class="list">
        <li v-for="row in view?.receipts" :key="row.id" class="row" :data-testid="`receipt-${row.bankRef}`">
          <div>
            <strong class="name">{{ row.bankRef }}</strong> · {{ money(row.amount, row.currency) }}
            <small>{{ t(`corrections.status.${row.status}`) }}{{ row.paymentReference ? ` (${row.paymentReference})` : '' }} · {{ day(row.receivedOn) }}{{ row.payer ? ` · ${row.payer}` : '' }}</small>
            <small v-if="row.resolution || row.note">{{ row.resolution || row.note }}</small>
          </div>
          <div v-if="row.status === 'OPEN'" class="buttons">
            <ButtonMain variant="main" type="button" @click="open('match', row)">{{ t('corrections.match') }}</ButtonMain>
            <ButtonMain variant="outline" type="button" @click="open('close', row)">{{ t('corrections.close') }}</ButtonMain>
          </div>
        </li>
      </ul>
    </section>

    <BaseModal :open="!!dialog" :title="dialog ? t(`corrections.${dialog.kind}`) : ''" @close="dialog = null">
      <form v-if="dialog" id="correction" class="bill-form" @submit.prevent="submit">
        <template v-if="dialog.kind === 'add'">
          <label class="bill-field"><span>{{ t('corrections.amount') }}</span><input v-model="form.amount" type="number" min="0.01" step="0.01" required data-testid="receipt-amount" /></label>
          <label class="bill-field"><span>{{ t('corrections.receivedOn') }}</span><input v-model="form.receivedOn" type="date" required data-testid="receipt-day" /></label>
          <label class="bill-field"><span>{{ t('corrections.bankRef') }}</span><input v-model="form.bankRef" maxlength="100" required data-testid="receipt-ref" /></label>
          <label class="bill-field"><span>{{ t('corrections.payer') }}</span><input v-model="form.payer" maxlength="200" /></label>
          <label class="bill-field"><span>{{ t('corrections.note') }}</span><input v-model="form.note" maxlength="1000" /></label>
        </template>
        <template v-else-if="dialog.kind === 'match'">
          <p>{{ dialog.row.bankRef }} · {{ money(dialog.row.amount, dialog.row.currency) }}</p>
          <p class="muted">{{ t('corrections.matchHint') }}</p>
          <label class="bill-field"><span>{{ t('corrections.reference') }}</span><input v-model="form.reference" maxlength="100" required data-testid="match-reference" /></label>
        </template>
        <template v-else>
          <p>{{ dialog.row.bankRef }} · {{ money(dialog.row.amount, dialog.row.currency) }}</p>
          <label class="bill-check"><input v-model="form.returned" type="checkbox" /> {{ t('corrections.returned') }}</label>
          <label class="bill-field"><span>{{ t('corrections.why') }}</span><input v-model="form.note" maxlength="1000" required data-testid="close-note" /></label>
        </template>
        <p v-if="problem" class="error" role="alert">{{ problem }}</p>
      </form>
      <template #footer>
        <ButtonMain variant="outline" type="button" @click="dialog = null">{{ t('common.cancel') }}</ButtonMain>
        <ButtonMain variant="main" type="submit" form="correction" :disabled="busy" data-testid="correction-save">{{ dialog ? t(`corrections.${dialog.kind}`) : '' }}</ButtonMain>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
/** Paid and not switched on, and money nobody knows the owner of (AG-19, AG-24). */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { useAdminNames } from '@/composables/useAdminNames'
import { correctionsService } from '@/services/corrections.service'
import { getErrorMessage } from '@/services/apiError'

const { t, locale } = useI18n()
const { moment } = useAdminNames()
const view = ref(null)
const busy = ref(false)
const done = ref(false)
const error = ref('')
const problem = ref('')
const dialog = ref(null)
const form = reactive({})

const money = (amount, currency) => new Intl.NumberFormat(locale.value, { style: 'currency', currency: currency || 'MKD', minimumFractionDigits: 0 }).format(amount)
const day = (iso) => iso.split('-').reverse().join('.')

async function run(ask, where = error) {
  busy.value = true
  done.value = false
  where.value = ''
  try {
    view.value = await ask()
    return true
  } catch (e) {
    where.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}

function open(kind, row = null) {
  Object.assign(form, { amount: '', receivedOn: '', bankRef: '', payer: '', note: '', reference: '', returned: false })
  problem.value = ''
  dialog.value = { kind, row }
}

async function submit() {
  const { kind, row } = dialog.value
  const ask = {
    add: () => correctionsService.addReceipt({ amount: Number(form.amount), receivedOn: form.receivedOn, bankRef: form.bankRef.trim(), payer: form.payer.trim() || null, note: form.note.trim() || null }),
    match: () => correctionsService.match(row.id, form.reference.trim()),
    close: () => correctionsService.close(row.id, { returned: form.returned, note: form.note.trim() }),
  }[kind]
  if (!(await run(ask, problem))) return
  dialog.value = null
  done.value = true
}

onMounted(() => run(() => correctionsService.view()))
</script>

<style scoped src="./billing-panel.css"></style>
<style scoped src="./billing-list.css"></style>
