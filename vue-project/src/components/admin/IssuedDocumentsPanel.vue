<template>
  <div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <section aria-labelledby="missing-title" data-testid="missing-documents">
      <h2 id="missing-title" class="title">{{ t('adminDocs.missing') }}</h2>
      <p v-if="view && !view.missing.length" class="muted">{{ t('adminDocs.missingEmpty') }}</p>
      <ul v-else class="list">
        <li v-for="row in view?.missing" :key="row.paymentId" class="row">
          <div><strong class="name">{{ row.buyer }}</strong> · {{ planMoney(row.amount) }} {{ row.currency }}<small>{{ row.reference }}</small></div>
          <ButtonMain variant="main" type="button" :disabled="busy" @click="run(() => documentsService.retry(row.paymentId))">{{ t('adminDocs.retry') }}</ButtonMain>
        </li>
      </ul>
    </section>

    <section class="next" aria-labelledby="issued-title" data-testid="issued-documents">
      <h2 id="issued-title" class="title">{{ t('adminDocs.issued') }}</h2>
      <ButtonMain variant="outline" type="button" data-testid="document-upload" @click="open">{{ t('adminDocs.upload') }}</ButtonMain>
      <p v-if="view && !view.issued.length" class="muted">{{ t('adminDocs.issuedEmpty') }}</p>
      <ul v-else class="list">
        <li v-for="row in view?.issued" :key="row.id" class="row">
          <div>
            <strong class="name">{{ t(`adminDocs.kind.${row.kind}`) }} {{ row.number }}</strong> · {{ planMoney(row.amount) }} {{ row.currency }}
            <small>{{ row.buyer }} · {{ row.issuedOn.split('-').reverse().join('.') }} · {{ row.paymentReference }}{{ row.invoiceNumber ? ` · ${t('adminDocs.forInvoice', { number: row.invoiceNumber })}` : '' }}{{ row.uploaded ? ` · ${t('adminDocs.attached')}` : '' }}</small>
          </div>
          <ButtonMain v-if="row.hasPdf" variant="outline" type="button" @click="documentsService.download(row)">PDF</ButtonMain>
        </li>
      </ul>
    </section>

    <BaseModal :open="asking" :title="t('adminDocs.upload')" @close="asking = false">
      <form id="attach-document" class="bill-form" @submit.prevent="upload">
        <p class="muted">{{ t('adminDocs.uploadIntro') }}</p>
        <label class="bill-field"><span>{{ t('adminDocs.reference') }}</span><input v-model.trim="form.reference" maxlength="100" required data-testid="document-reference" /></label>
        <label class="bill-field"><span>{{ t('adminDocs.kindLabel') }}</span>
          <select v-model="form.kind"><option v-for="kind in ['INVOICE', 'CREDIT_NOTE']" :key="kind" :value="kind">{{ t(`adminDocs.kind.${kind}`) }}</option></select></label>
        <label class="bill-field"><span>{{ t('adminDocs.number') }}</span><input v-model.trim="form.number" maxlength="40" required data-testid="document-number" /></label>
        <label class="bill-field"><span>{{ t('adminDocs.issuedOn') }}</span><input v-model="form.issuedOn" type="date" required data-testid="document-day" /></label>
        <label class="bill-field"><span>{{ t('adminDocs.amount') }}</span><input v-model="form.amount" type="number" min="0.01" step="0.01" /></label>
        <label class="bill-field"><span>PDF</span><input type="file" accept="application/pdf" required data-testid="document-file" @change="form.file = $event.target.files[0]" /></label>
        <p v-if="problem" class="error" role="alert">{{ problem }}</p>
      </form>
      <template #footer>
        <ButtonMain variant="outline" type="button" @click="asking = false">{{ t('common.cancel') }}</ButtonMain>
        <ButtonMain variant="main" type="submit" form="attach-document" :disabled="busy" data-testid="document-save">{{ t('adminDocs.upload') }}</ButtonMain>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
/** What Ivy issued to firms, and what was paid and has no paper yet (AG-22). */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { documentsService } from '@/services/documents.service'
import { getErrorMessage } from '@/services/apiError'
import { planMoney } from '@/utils/planMoney'

const { t } = useI18n()
const view = ref(null)
const busy = ref(false)
const error = ref('')
const problem = ref('')
const asking = ref(false)
const form = reactive({})

async function run(ask, where = error) {
  busy.value = true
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

function open() {
  Object.assign(form, { reference: '', kind: 'INVOICE', number: '', issuedOn: '', amount: '', file: null })
  problem.value = ''
  asking.value = true
}

async function upload() {
  if (await run(() => documentsService.upload({ ...form }), problem)) asking.value = false
}

onMounted(() => run(() => documentsService.view()))
</script>

<style scoped src="./billing-panel.css"></style>
<style scoped src="./billing-list.css"></style>
