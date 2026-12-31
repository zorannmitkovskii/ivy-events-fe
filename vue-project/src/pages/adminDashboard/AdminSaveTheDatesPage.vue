<template>
  <div>
    <PageHead :title="t('saveTheDate.admin.title')" :subtitle="t('saveTheDate.admin.subtitle')" />
    <p v-if="numbers" class="muted" data-testid="std-numbers">
      {{ t('saveTheDate.admin.numbers', { made: numbers.made, to: numbers.toInvitation, paid: numbers.paid }) }}
    </p>
    <form class="find" role="search" @submit.prevent="load(0)">
      <input v-model="q" type="search" maxlength="80" :placeholder="t('saveTheDate.admin.search')" :aria-label="t('saveTheDate.admin.search')" />
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" class="empty">{{ t('common.loading') }}</p>
    <p v-else-if="!rows.length" class="empty">{{ t('saveTheDate.admin.empty') }}</p>
    <template v-else>
      <div class="card tbl-card">
        <table class="tbl" data-testid="std-table">
          <caption class="sr-only">{{ t('saveTheDate.admin.title') }}</caption>
          <thead><tr><th v-for="column in ['couple', 'date', 'message', 'status']" :key="column" scope="col">{{ t(`saveTheDate.admin.th.${column}`) }}</th><th></th></tr></thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td><a :href="`/${row.lang}/std/${row.code}`" target="_blank" rel="noopener">{{ row.firstName }} &amp; {{ row.secondName }}</a><span class="block small muted">{{ row.design }}</span></td>
              <td class="nowrap">{{ day(row.date) }}<span class="block small muted">{{ row.city }}</span></td>
              <td>{{ row.message || '—' }}</td>
              <td>{{ t(`saveTheDate.admin.status.${row.status}`) }}</td>
              <td>
                <button v-if="row.status !== 'DELETED'" type="button" class="act" :disabled="busy === row.id" data-testid="std-block" @click="block(row)">
                  {{ t(row.status === 'BLOCKED' ? 'saveTheDate.admin.unblock' : 'saveTheDate.admin.block') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="pages > 1" class="pager">
        <button type="button" :disabled="page === 0" @click="load(page - 1)">{{ t('adminPayments.previous') }}</button>
        <span>{{ t('adminPayments.pageOf', { page: page + 1, pages }) }}</span>
        <button type="button" :disabled="page + 1 >= pages" @click="load(page + 1)">{{ t('adminPayments.next') }}</button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { useAdminNames } from '@/composables/useAdminNames'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import { getErrorMessage } from '@/services/apiError'
import { saveTheDateService } from '@/services/saveTheDate.service'

/** What couples shared (TD-19), and turning off a page that offends. */
const { t } = useI18n()
const { day } = useAdminNames()
const q = ref('')
const rows = ref([])
const numbers = ref(null)
const page = ref(0)
const pages = ref(1)
const loading = ref(true)
const busy = ref('')
const error = ref('')

async function load(to = 0) {
  loading.value = true
  error.value = ''
  try {
    const found = await saveTheDateService.list({ q: q.value.trim(), page: to })
    numbers.value = found.numbers
    rows.value = found.pages.content
    page.value = to
    pages.value = found.pages.totalPages
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}
onMounted(() => load())

async function block(row) {
  busy.value = row.id
  error.value = ''
  try {
    const changed = await saveTheDateService.block(row.id, row.status !== 'BLOCKED')
    rows.value = rows.value.map((other) => (other.id === row.id ? changed : other))
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.find { margin: 14px 0; }
.find input { min-height: 44px; min-width: 240px; box-sizing: border-box; padding: 8px 12px; border: 1px solid var(--line); border-radius: 9px; background: var(--surface); color: var(--ink); font: inherit; font-size: 14px; }
.error { font-size: 14px; color: var(--error); }
.tbl-card { overflow-x: auto; }
.nowrap { white-space: nowrap; }
.block { display: block; }
.small { font-size: 12.5px; }
.act { min-height: 34px; padding: 5px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; }
.act:disabled { opacity: 0.55; cursor: progress; }
.act:focus-visible { outline: 2px solid var(--ivy); outline-offset: 2px; }
.pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 16px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
