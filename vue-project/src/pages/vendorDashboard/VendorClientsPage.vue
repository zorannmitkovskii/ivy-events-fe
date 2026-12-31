<template>
  <div>
    <PageHead :title="t('vendorWork.clients.title')" :subtitle="t('vendorWork.clients.subtitle')" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <template v-if="!openId">
      <label class="find">{{ t('vendorWork.clients.find') }}<input v-model="q" type="search" :placeholder="t('vendorWork.clients.findHint')" data-testid="client-find" /></label>
      <p v-if="!cards" class="muted">{{ t('common.loading') }}</p>
      <p v-else-if="!cards.length" class="card empty">{{ t(q ? 'vendorWork.clients.noMatch' : 'vendorWork.clients.none') }}</p>
      <ul v-else class="card lines">
        <li v-for="card in cards" :key="card.id" class="line">
          <RouterLink class="client" data-testid="client-card" :to="{ name: 'vendor.clients', query: { client: card.id } }">
            <b>{{ card.name }}</b>
            <small>{{ [t(`vendorWork.clients.kind.${card.kind}`), card.phone, card.email].filter(Boolean).join(' · ') }}</small>
          </RouterLink>
          <small class="counts">{{ t('vendorWork.clients.counts', { open: card.open, booked: card.booked }) }}</small>
        </li>
      </ul>
    </template>

    <template v-else>
      <RouterLink class="back" :to="{ name: 'vendor.clients' }">← {{ t('vendorWork.clients.all') }}</RouterLink>
      <p v-if="!detail" class="muted">{{ t('common.loading') }}</p>
      <template v-else>
        <section class="card" aria-labelledby="client-work">
          <h2 id="client-work">{{ detail.client.name }}</h2>
          <ul class="lines">
            <li v-for="work in detail.work" :key="work.inquiryId" class="line" data-testid="client-work">
              <RouterLink class="client" :to="{ name: 'vendor.inbox', query: { inquiry: work.inquiryId } }">
                <b>{{ work.service || work.eventType || t('vendorWork.clients.request') }}</b>
                <small>{{ [work.eventDate && formatDay(work.eventDate, locale), t(`vendorWork.source.${work.source}`), t('vendorWork.clients.askedOn', { day: formatDay(work.createdAt, locale) })].filter(Boolean).join(' · ') }}</small>
                <small v-if="work.quoteStatus === 'SENT' && work.quoteExpiresAt">{{ t('quotes.expires', { when: momentText(work.quoteExpiresAt, locale) }) }}</small>
                <small v-if="work.bookedFor && work.bookingStatus !== 'CANCELLED'">{{ t(`vendorWork.booking.${work.bookingStatus}`) }}: {{ momentText(work.bookedFor, locale) }}</small>
              </RouterLink>
              <span class="pill slate">{{ t(`vendorWork.workflow.${work.stage}`) }}</span>
            </li>
          </ul>
          <ul v-if="detail.jobs?.length" class="lines">
            <li v-for="job in detail.jobs" :key="job.bookingId" class="line" data-testid="client-job">
              <div><b>{{ job.title }}</b><small>{{ t('outsideJob.mark', { source: t(`vendorWork.source.${job.source}`) }) }} · {{ momentText(job.startsAt, locale) }}</small></div>
              <span class="pill slate">{{ t(`vendorPortal.status.${job.status}`) }}</span>
            </li>
          </ul>
          <p v-if="!detail.work.length && !detail.jobs?.length" class="empty">{{ t('vendorWork.clients.noWork') }}</p>
        </section>

        <form class="card edit" data-testid="client-form" @submit.prevent="save">
          <h2>{{ t('vendorWork.clients.contact') }}</h2>
          <div class="pair">
            <label>{{ t('vendorWork.entry.name') }}<input v-model.trim="draft.name" maxlength="160" required /></label>
            <label>{{ t('vendorWork.clients.kindLabel') }}
              <select v-model="draft.kind"><option v-for="kind in ['PERSON', 'COMPANY', 'AGENCY']" :key="kind" :value="kind">{{ t(`vendorWork.clients.kind.${kind}`) }}</option></select>
            </label>
            <label>{{ t('vendorWork.entry.phone') }}<input v-model.trim="draft.phone" type="tel" maxlength="40" /></label>
            <label>{{ t('vendorWork.entry.email') }}<input v-model.trim="draft.email" type="email" maxlength="200" data-testid="client-email" /></label>
          </div>
          <label>{{ t('vendorWork.clients.note') }}<textarea v-model.trim="draft.note" rows="3" maxlength="2000"></textarea></label>
          <div><button type="submit" class="btn btn-primary btn-sm" :disabled="saving" data-testid="client-save">{{ t('common.save') }}</button> <span role="status">{{ saved ? t('vendorWork.clients.saved') : '' }}</span></div>
        </form>

        <section v-if="detail.changes.length" class="card" aria-labelledby="client-changes">
          <h2 id="client-changes">{{ t('vendorWork.clients.changes') }}</h2>
          <ul class="lines">
            <li v-for="(change, index) in detail.changes" :key="index" class="line" data-testid="client-change">
              <div><b>{{ t(`vendorWork.clients.field.${change.field}`) }}: {{ shown(change, change.was) }} → {{ shown(change, change.became) }}</b>
                <small>{{ [change.by, momentText(change.at, locale)].filter(Boolean).join(' · ') }}</small></div>
            </li>
          </ul>
        </section>
      </template>
    </template>
  </div>
</template>

<script setup>
/** The vendor's own clients: one contact, and every request of theirs with its own dates (VD-34). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { formatDay } from '@/utils/agencyFormat.js'

const { t, locale } = useI18n()
const route = useRoute()
const openId = computed(() => (route.query.client ? String(route.query.client) : ''))
const q = ref('')
const cards = ref(null)
const detail = ref(null)
const draft = reactive({ name: '', kind: 'PERSON', phone: '', email: '', note: '' })
const saving = ref(false)
const saved = ref(false)
const error = ref('')

const shown = (change, value) => (value ? (change.field === 'kind' ? t(`vendorWork.clients.kind.${value}`) : value) : '—')

let turn = 0
async function load() {
  const mine = ++turn
  error.value = ''
  try {
    if (openId.value) {
      detail.value = null
      const found = unwrap(await vendorWorkspaceService.client(openId.value))
      if (mine === turn) show(found)
    } else {
      const found = unwrap(await vendorWorkspaceService.clients(q.value.trim()))
      if (mine === turn) cards.value = Array.isArray(found) ? found : []
    }
  } catch (failure) {
    if (mine === turn) error.value = getErrorMessage(failure)
  }
}

function show(found) {
  detail.value = found
  const { name, kind, phone, email } = found.client
  Object.assign(draft, { name, kind, phone: phone || '', email: email || '', note: found.note || '' })
}

async function save() {
  saving.value = true
  saved.value = false
  error.value = ''
  try {
    show(unwrap(await vendorWorkspaceService.changeClient(openId.value, { ...draft, phone: draft.phone || null, email: draft.email || null, note: draft.note || null })))
    saved.value = true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}

watch(openId, () => { saved.value = false; load() }, { immediate: true })
let typing
watch(q, () => { clearTimeout(typing); typing = setTimeout(load, 250) })
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
.find { display: grid; gap: 6px; max-width: 420px; margin-bottom: 16px; font-size: 14px; font-weight: 600; }
.client { display: grid; gap: 2px; min-width: 0; min-height: 44px; align-content: center; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
.client:hover b { text-decoration: underline; }
.counts { color: var(--ink-3); }
.back { display: inline-flex; align-items: center; min-height: 44px; margin-bottom: 8px; color: var(--ivy-ink, var(--ink)); }
.card { margin-bottom: 16px; }
.edit { display: grid; gap: 14px; }
.card h2 { margin: 0 0 6px; font-size: 20px; }
.edit label { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
.find input, .edit input, .edit select, .edit textarea { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; font-weight: 400; }
.error { color: var(--rose-ink); }
</style>
