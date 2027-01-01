<template>
  <div>
    <PageHead :title="t('vendorHistory.title')" :subtitle="t(inquiryId ? 'vendorHistory.ofOne' : 'vendorHistory.subtitle')">
      <template v-if="inquiryId" #actions><RouterLink class="btn btn-ghost btn-sm" :to="{ name: 'vendor.history' }">{{ t('vendorHistory.all') }}</RouterLink></template>
    </PageHead>
    <p v-if="!isOwner" class="card">{{ t('vendorHistory.ownerOnly') }}</p>
    <template v-else>
      <label class="filter">{{ t('vendorHistory.kindLabel') }}
        <select v-model="kind"><option value="">{{ t('vendorHistory.everything') }}</option><option v-for="one in KINDS" :key="one" :value="one">{{ t(`vendorHistory.kind.${one}`) }}</option></select>
      </label>
      <p v-if="error" class="error" role="alert">{{ error }} <button type="button" class="btn btn-ghost btn-sm" @click="read(0)">{{ t('directory.retry') }}</button></p>
      <p v-else-if="!entries" class="muted">{{ t('common.loading') }}</p>
      <p v-else-if="!entries.length" class="card">{{ t('vendorHistory.none') }}</p>
      <ol v-if="entries?.length" class="card entries" data-testid="history">
        <li v-for="one in entries" :key="one.id">
          <b>{{ name(one.action) }}</b>
          <RouterLink v-if="one.bookingId && one.about" :to="{ name: 'vendor.job', params: { lang: locale, bookingId: one.bookingId } }">{{ one.about }}</RouterLink>
          <RouterLink v-else-if="one.inquiryId && one.about" :to="{ name: 'vendor.inbox', query: { inquiry: one.inquiryId } }">{{ one.about }}</RouterLink>
          <span v-if="facts(one)">{{ facts(one) }}</span>
          <small>{{ momentText(one.at, locale) }} · {{ one.who || t(`vendorHistory.side.${one.side}`) }}<template v-if="one.inquiryId && !inquiryId"> · <RouterLink :to="{ name: 'vendor.history', query: { inquiry: one.inquiryId } }">{{ t('vendorHistory.follow') }}</RouterLink></template></small>
        </li>
      </ol>
      <button v-if="more" type="button" class="btn btn-ghost" :disabled="loading" @click="read(page + 1)">{{ t('vendorHistory.more') }}</button>
    </template>
  </div>
</template>

<script setup>
/** Who decided what about the vendor's work, the newest first; for the owner alone (VD-65). */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import { dayText, momentText } from '@/composables/useAdminNames'
import { actionKey } from '@/config/auditActions.js'
import { getErrorMessage } from '@/services/apiError'
import { hasRole } from '@/services/auth.service'
import { vendorNumbersService } from '@/services/vendorNumbers.service'
import { termText } from '@/utils/termText'

const KINDS = ['REQUEST', 'OFFER', 'TERM', 'WORK', 'MONEY', 'TEAM', 'EXPORT']

const { t, te, locale } = useI18n()
const route = useRoute()
const isOwner = hasRole('VENDOR')
const inquiryId = computed(() => route.query.inquiry || undefined)
const kind = ref('')
const entries = ref(null)
const page = ref(0)
const more = ref(false)
const loading = ref(false)
const error = ref('')
let asking = 0

const name = (action) => (te(`auditLog.actions.${actionKey(action)}`, 'mk') ? t(`auditLog.actions.${actionKey(action)}`) : action)

function facts(one) {
  const { version, amount, total, rows, from, to, until, startsAt, endsAt, followUpOn } = one.facts
  const moved = one.action === 'VENDOR_INQUIRY_MOVED' && from && to
  const stage = (value) => (te(`vendorWork.workflow.${value}`, 'mk') ? t(`vendorWork.workflow.${value}`) : value)
  return [
    version && t('vendorHistory.fact.version', { n: version }),
    (amount || total) && t('vendorHistory.fact.amount', { n: amount || total }),
    moved && `${stage(from)} → ${stage(to)}`,
    one.action === 'VENDOR_RESULTS_EXPORTED' && `${dayText(from, locale.value)} – ${dayText(to, locale.value)}`,
    one.action === 'VENDOR_AVAILABILITY_SET' && from && termText(from, to, locale.value),
    startsAt && endsAt && termText(startsAt, endsAt, locale.value),
    until && t('vendorHistory.fact.until', { when: momentText(until, locale.value) }),
    followUpOn && dayText(followUpOn, locale.value),
    rows != null && t('vendorHistory.fact.rows', { n: rows }),
  ].filter(Boolean).join(' · ')
}

async function read(next) {
  const mine = ++asking
  loading.value = true
  error.value = ''
  try {
    const found = await vendorNumbersService.history({ inquiryId: inquiryId.value, kind: kind.value || undefined, page: next })
    if (mine !== asking) return
    entries.value = next ? [...entries.value, ...found.entries] : found.entries
    more.value = found.more
    page.value = next
  } catch (failure) {
    if (mine === asking) error.value = getErrorMessage(failure)
  } finally {
    if (mine === asking) loading.value = false
  }
}

watch([kind, inquiryId], () => { if (isOwner) { entries.value = null; more.value = false; read(0) } }, { immediate: true })
</script>

<style scoped>
.card { padding: 14px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.filter { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 14px; color: var(--ink-2); font-size: 14px; }
.filter select { min-height: 44px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: inherit; font: inherit; }
.entries { margin: 0 0 14px; list-style: none; }
.entries li { display: flex; flex-wrap: wrap; gap: 2px 10px; padding: 11px 0; border-top: 1px solid var(--line); font-size: 14px; overflow-wrap: anywhere; }
.entries li:first-child { border-top: 0; }
.entries a { color: inherit; }
.entries small { flex-basis: 100%; color: var(--ink-3); }
.muted { color: var(--ink-3); }
.error { color: var(--rose-ink); }
</style>
