<template>
  <section aria-labelledby="add-on-orders-title">
    <h2 id="add-on-orders-title" class="title">{{ t('adminAddOns.orders.title') }}</h2>
    <p class="muted">{{ t('adminAddOns.orders.intro') }}</p>

    <div class="switch" role="group" :aria-label="t('adminAddOns.orders.title')">
      <button type="button" :aria-pressed="!done" @click="show(false)">{{ t('adminAddOns.orders.waiting') }}</button>
      <button type="button" :aria-pressed="done" data-testid="orders-done" @click="show(true)">{{ t('adminAddOns.orders.finished') }}</button>
    </div>

    <p v-if="error" class="error" role="alert">
      {{ error }} <button type="button" class="link" @click="load">{{ t('guests.retry') }}</button>
    </p>
    <DataTable v-else :columns="columns" :rows="rows" row-key="id" :loading="loading" :empty-title="t(done ? 'adminAddOns.orders.noneFinished' : 'adminAddOns.orders.noneWaiting')">
      <template #cell-name="{ row }">
        <strong>{{ row.name }}</strong>
        <div v-if="row.note" class="muted small">{{ row.note }}</div>
      </template>
      <template #cell-event="{ row }">
        {{ row.eventName || '—' }}
        <div class="muted small">{{ row.eventDate ? day(row.eventDate) : t('adminAddOns.orders.noDate') }}</div>
      </template>
      <template #cell-customer="{ row }">
        <a v-if="row.customerEmail" :href="`mailto:${row.customerEmail}`">{{ row.customerEmail }}</a>
        <template v-else>—</template>
      </template>
      <template #cell-paid="{ row }">{{ momentDay(row.paidAt) }}<div class="muted small">{{ row.price }} {{ row.currency }}</div></template>
      <template #cell-actions="{ row }">
        <button v-if="done" type="button" class="btn" :disabled="saving" @click="mark(row, false)">{{ t('adminAddOns.orders.reopen') }}</button>
        <button v-else type="button" class="btn-main" :data-testid="`order-done-${row.id}`" @click="finish(row)">{{ t('adminAddOns.orders.finish') }}</button>
      </template>
      <template v-if="pages > 1" #footer>
        <div class="pager">
          <button type="button" class="btn" :disabled="page === 0" @click="go(page - 1)">{{ t('adminPayments.previous') }}</button>
          <span>{{ t('adminPayments.pageOf', { page: page + 1, pages }) }}</span>
          <button type="button" class="btn" :disabled="page + 1 >= pages" @click="go(page + 1)">{{ t('adminPayments.next') }}</button>
        </div>
      </template>
    </DataTable>

    <BaseModal :open="!!current" :title="t('adminAddOns.orders.finishTitle')" @close="current = null">
      <form v-if="current" id="order-form" class="form" @submit.prevent="mark(current, true)">
        <p>{{ t('adminAddOns.orders.finishHint', { name: current.name, event: current.eventName || '—' }) }}</p>
        <label for="order-note">{{ t('adminAddOns.orders.note') }}</label>
        <textarea id="order-note" v-model="note" rows="3" maxlength="1000" />
        <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
      </form>
      <template #footer>
        <button type="button" class="btn" @click="current = null">{{ t('common.cancel') }}</button>
        <button type="submit" form="order-form" class="btn-main" :disabled="saving" data-testid="order-confirm">{{ t('adminAddOns.orders.finish') }}</button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
import { useAdminNames } from '@/composables/useAdminNames'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import DataTable from '@/components/ui/DataTable.vue'
import { addOnsService } from '@/services/addOns.service'
import { getErrorMessage } from '@/services/apiError'

/** Manual services that were paid and somebody on the team has to do. */
const PAGE_SIZE = 25

const { t } = useI18n()
const { day, momentDay } = useAdminNames()
const rows = ref([])
const pages = ref(1)
const page = ref(0)
const done = ref(false)
const loading = ref(true)
const error = ref('')
const current = ref(null)
const note = ref('')
const saving = ref(false)
const saveError = ref('')

const columns = computed(() => [
  { key: 'name', label: t('adminAddOns.orders.service') },
  { key: 'event', label: t('adminPayments.awaiting.event') },
  { key: 'customer', label: t('adminPayments.awaiting.customer') },
  { key: 'paid', label: t('adminPayments.paidAt') },
  { key: 'actions', label: t('adminPackages.actions'), align: 'right' },
])

onMounted(load)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const response = await addOnsService.orders({ done: done.value, page: page.value, size: PAGE_SIZE })
    const body = response?.data ?? response ?? {}
    rows.value = body.content ?? []
    pages.value = Math.ceil((body.totalElements ?? body.page?.totalElements ?? rows.value.length) / PAGE_SIZE) || 1
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

function show(finished) {
  done.value = finished
  go(0)
}

function go(next) {
  page.value = next
  load()
}

function finish(row) {
  note.value = ''
  saveError.value = ''
  current.value = row
}

async function mark(row, finished) {
  if (saving.value) return
  saving.value = true
  try {
    await addOnsService.markDone(row.id, { done: finished, note: finished ? note.value.trim() : row.note })
    current.value = null
    if (rows.value.length === 1 && page.value > 0) page.value -= 1
    await load()
  } catch (failure) {
    if (finished) saveError.value = getErrorMessage(failure)
    else error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}

</script>

<style scoped>
.title { margin: 0 0 4px; font-size: 18px; font-weight: 700; color: var(--ink); }
.muted { margin: 0; color: var(--ink-3); font-size: 14px; }
.small { font-size: 13px; }
.switch { display: flex; gap: 8px; margin: 16px 0; }
.switch button { padding: 8px 16px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--ink-2); font-size: 14px; font-weight: 600; cursor: pointer; }
.switch button[aria-pressed='true'] { background: var(--brand-main); border-color: var(--brand-main); color: var(--on-ivy); }
.btn, .btn-main { padding: 9px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
.btn { border: 1px solid var(--line); background: var(--card); color: var(--ink-2); }
.btn-main { border: 1px solid var(--brand-main); background: var(--brand-main); color: var(--on-ivy); }
.btn:disabled, .btn-main:disabled { opacity: 0.6; cursor: not-allowed; }
.link { border: none; background: none; color: inherit; text-decoration: underline; cursor: pointer; }
.error { margin: 0; padding: 8px 12px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; color: #b91c1c; font-size: 14px; }
.pager { display: flex; align-items: center; gap: 12px; padding: 12px; font-size: 14px; }
.form { display: flex; flex-direction: column; gap: 10px; font-size: 14px; }
.form p { margin: 0; }
.form textarea { width: 100%; padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px; font: inherit; }
</style>
