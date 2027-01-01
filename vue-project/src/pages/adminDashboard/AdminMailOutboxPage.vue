<template>
  <div class="outbox">
    <header class="head">
      <h1>{{ t('mailOutbox.title') }}</h1>
      <p class="sub">{{ t('mailOutbox.subtitle') }}</p>
    </header>

    <p v-if="loading" class="state">{{ t('mailOutbox.loading') }}</p>

    <template v-else-if="overview">
      <dl class="counts">
        <div v-for="status in STATUSES" :key="status" :class="['count', status.toLowerCase()]" :data-testid="`count-${status}`">
          <dt>{{ t(`mailOutbox.status.${status}`) }}</dt>
          <dd>{{ overview.counts?.[status] ?? 0 }}</dd>
          <dd class="means">{{ t(`mailOutbox.means.${status}`) }}</dd>
        </div>
      </dl>

      <section class="card">
        <h2>{{ t('mailOutbox.failedTitle') }}</h2>
        <p v-if="(overview.counts?.FAILED ?? 0) > (overview.failed?.length ?? 0)" class="state" data-testid="failed-shown">{{ t('mailOutbox.shownOf', { shown: overview.failed?.length ?? 0, total: overview.counts.FAILED }) }}</p>
        <p v-if="!overview.failed?.length" class="state">{{ t('mailOutbox.noFailed') }}</p>
        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{{ t('mailOutbox.th.kind') }}</th>
                <th>{{ t('mailOutbox.th.to') }}</th>
                <th>{{ t('mailOutbox.th.reason') }}</th>
                <th>{{ t('mailOutbox.th.attempts') }}</th>
                <th>{{ t('mailOutbox.th.createdAt') }}</th>
                <th><span class="sr-only">{{ t('mailOutbox.retry') }}</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="mail in overview.failed" :key="mail.id">
                <td>{{ t(`mailOutbox.kind.${mail.kind}`) }}</td>
                <td>{{ mail.to || '—' }}</td>
                <td class="reason">
                  <template v-if="mail.cause">{{ t(`mailOutbox.cause.${mail.cause}`) }}</template>
                  <small v-if="mail.reason">{{ mail.reason }}</small>
                  <template v-if="!mail.cause && !mail.reason">—</template>
                </td>
                <td class="attempts" :data-label="t('mailOutbox.th.attempts')">{{ mail.attempts }}</td>
                <td>{{ when(mail.createdAt) }}</td>
                <td>
                  <span v-if="mail.expired" class="expired">{{ t('mailOutbox.expired') }}</span>
                  <button v-else class="link-btn" type="button" :disabled="busy === mail.id" @click="retry(mail)">
                    {{ t('mailOutbox.retry') }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { useAdminNames } from '@/composables/useAdminNames'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { mailOutboxService } from '@/services/mailOutbox.service'

const { t } = useI18n()

const STATUSES = ['PENDING', 'FAILED', 'SENT', 'SKIPPED']

const overview = ref(null)
const loading = ref(true)
const error = ref('')
/** The mail whose "send again" is on its way. */
const busy = ref('')

onMounted(load)

async function load() {
  try {
    const response = await mailOutboxService.overview()
    overview.value = response?.data ?? response
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function retry(mail) {
  error.value = ''
  busy.value = mail.id
  try {
    await mailOutboxService.retry(mail.id)
    await load()
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = ''
  }
}

const { moment: when } = useAdminNames()
</script>

<style scoped>
.outbox { display: flex; flex-direction: column; gap: 16px; padding: 4px; }
.head h1 { margin: 0; font-size: 22px; }
.sub { margin: 4px 0 0; font-size: 13px; color: var(--ink-2); }

.counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin: 0; }
.count { padding: 14px 16px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); }
.count dt { font-size: 12.5px; color: var(--ink-3); }
.count dd { margin: 4px 0 0; font-size: 24px; font-weight: 600; }
.count .means { font-size: 12.5px; font-weight: 400; line-height: 1.45; color: var(--ink-2); }
.count.failed dd:not(.means) { color: var(--error); }

.card { padding: 16px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); }
.card h2 { margin: 0 0 10px; font-size: 16px; }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { padding: 9px 10px; text-align: left; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-size: 12px; font-weight: 600; color: var(--ink-3); white-space: nowrap; }
.reason { max-width: 420px; overflow-wrap: anywhere; }
.reason small { display: block; margin-top: 2px; font-size: 12px; color: var(--ink-3); }
.expired { font-size: 12.5px; color: var(--ink-3); }

.link-btn { min-height: 32px; border: 0; background: none; color: var(--brand); cursor: pointer; font-size: 13px; padding: 0; white-space: nowrap; }
.link-btn:disabled { opacity: .5; cursor: default; }
@media (max-width: 720px) {
  thead { display: none; }
  table, tbody, tr, td { display: block; }
  tr { padding: 12px 0; border-bottom: 1px solid var(--line); }
  td { padding: 2px 0; border: 0; }
  td:first-child { font-weight: 600; }
  .reason { max-width: none; }
  .attempts::before { content: attr(data-label) ': '; color: var(--ink-3); }
  .link-btn { min-height: 44px; }
}
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.state { color: var(--ink-2); margin: 0; }
.error { font-size: 13px; color: var(--error); }
</style>
