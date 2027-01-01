<template>
  <section v-if="cases.length" class="attention-today" aria-labelledby="attention-today-title" data-testid="attention-today">
    <header>
      <h2 id="attention-today-title">{{ t('adminOverview.attention') }}</h2>
      <!-- The period above does not reach these: an old unsolved case is still one. -->
      <p>{{ t('adminOverview.today.scope') }}</p>
    </header>

    <p v-if="nothing" class="none" role="status">{{ t('adminOverview.today.none') }}</p>
    <ul v-else>
      <li v-for="item in shown" :key="item.key" :data-testid="`attention-${item.key}`">
        <RouterLink v-if="item.count" :to="item.to" class="case">
          <b>{{ item.count }}</b>
          <span>{{ t(`adminOverview.today.${item.key}`, item.count) }}</span>
          <span class="open">{{ t('adminOverview.today.open') }} <span aria-hidden="true">→</span></span>
        </RouterLink>
        <div v-else class="case">
          <b aria-hidden="true">{{ item.failed ? '!' : '…' }}</b>
          <span :role="item.failed ? 'alert' : null">{{ t(`adminOverview.today.${item.failed ? 'failed' : 'loading'}`, { what: t(`adminOverview.today.names.${item.key}`) }) }}</span>
          <button v-if="item.failed" type="button" class="open" @click="read(item)">{{ t('adminOverview.today.retry') }}</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
/**
 * What an administrator has to decide on now, the most urgent first (AUI-01).
 *
 * Each number is the total of the very list it opens, read from the same
 * endpoint. Only screens this person may open are asked about, and one that
 * fails leaves the others standing.
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { usePrivileges } from '@/composables/usePrivileges'
import { agencyRegistryService } from '@/services/agencyRegistry.service'
import { mailOutboxService } from '@/services/mailOutbox.service'
import { paymentsService } from '@/services/payments.service'
import { vendorApplicationService } from '@/services/vendorDirectory.service'

const { t } = useI18n()
const route = useRoute()
const { can, load: loadPrivileges } = usePrivileges()

const body = (response) => response?.data?.data ?? response?.data ?? response ?? {}
const total = (page) => Number(body(page).totalElements ?? 0)
const length = (list) => (Array.isArray(body(list)) ? body(list).length : 0)
const at = (path, query) => () => ({ path: `/${route.params.lang || 'mk'}/admin/${path}`, query })

const ALL = [
  { key: 'payments', screen: 'payments', to: at('payments', { status: 'AWAITING' }), count: async () => total(await paymentsService.awaitingConfirmation({ size: 1 })) },
  { key: 'transfers', screen: 'payments', to: at('payments', { status: 'TRANSFERS' }), count: async () => total(await paymentsService.awaitingConfirmation({ size: 1, provider: 'BANK_TRANSFER' })) },
  { key: 'agencies', screen: 'organizers', to: at('organizers', { status: 'PENDING' }), count: async () => Number(body(await agencyRegistryService.page({ status: 'PENDING', size: 1 })).counts?.pending ?? 0) },
  { key: 'vendors', screen: 'vendor-queue', to: at('vendor-queue', { status: 'SUBMITTED' }), count: async () => length(await vendorApplicationService.queue('SUBMITTED')) },
  { key: 'changes', screen: 'vendor-queue', to: at('vendor-queue', { status: 'CHANGES' }), count: async () => length(await vendorApplicationService.drafts()) },
  { key: 'mail', screen: 'mail-outbox', to: at('mail-outbox'), count: async () => Number(body(await mailOutboxService.overview()).counts?.FAILED ?? 0) },
]

const cases = ref([])
const shown = computed(() => cases.value.filter((item) => item.failed || item.loading || item.count))
const nothing = computed(() => !shown.value.length)

async function read(item) {
  Object.assign(item, { loading: true, failed: false })
  try {
    item.count = await item.ask()
  } catch {
    item.failed = true
  } finally {
    item.loading = false
  }
}

const load = () => Promise.all(cases.value.map(read))

onMounted(async () => {
  await loadPrivileges()
  cases.value = ALL.filter(({ screen }) => can(`admin:${screen}`))
    .map(({ key, to, count }) => reactive({ key, to: to(), ask: count, count: 0, loading: true, failed: false }))
  await load()
})

defineExpose({ reload: load })
</script>

<style scoped>
.attention-today { border: 1px solid var(--line); border-radius: 12px; background: var(--surface); overflow: hidden; }
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; padding: 12px 16px; }
h2 { margin: 0; font-size: 17px; font-weight: 600; color: var(--ink); }
header p { margin: 0; font-size: 13px; color: var(--ink-2); }
ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); margin: 0; padding: 0; list-style: none; gap: 1px; background: var(--line); border-top: 1px solid var(--line); }
li { display: grid; background: var(--surface); }
.case { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 16px; font-size: 15px; color: var(--ink); text-decoration: none; }
a.case:hover { background: var(--surface-2); }
a.case:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
.case b { min-width: 28px; font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.open { margin-left: auto; white-space: nowrap; font-size: 14px; font-weight: 600; color: var(--brand); }
button.open { min-height: 44px; border: 0; background: none; cursor: pointer; }
.none { margin: 0; padding: 14px 16px; border-top: 1px solid var(--line); font-size: 15px; color: var(--ink-2); }
@media (max-width: 720px) { ul { grid-template-columns: 1fr; } }
</style>
