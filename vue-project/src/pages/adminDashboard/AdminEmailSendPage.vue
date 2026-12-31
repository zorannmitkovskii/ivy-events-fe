<template>
  <div class="admin-page">
    <PageHeader :title="t('admin.emailSend.title')" :subtitle="t('admin.emailSend.subtitle')">
      <template #actions>
        <div class="header-actions">
          <span v-if="selected.size" class="selected-badge" data-testid="selected-count">{{ t('admin.emailSend.selectedCount', { count: selected.size }) }}</span>
          <button class="btn-send" type="button" :disabled="!canReview || reviewing" data-testid="review" @click="review">
            {{ reviewing ? t('marketingSend.preparing') : t('marketingSend.review') }}
          </button>
        </div>
      </template>
    </PageHeader>

    <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
    <p v-if="done" class="note" role="status" data-testid="done">{{ done }}</p>

    <div class="config-bar">
      <div class="config-field">
        <label class="config-label" for="send-template">{{ t('admin.emailSend.templateLabel') }}</label>
        <select id="send-template" v-model="templateId" class="filter-select">
          <option value="">{{ t('admin.emailSend.templatePlaceholder') }}</option>
          <option v-for="template in templates" :key="template.id" :value="template.id">{{ template.name }}</option>
        </select>
      </div>
      <div class="config-field config-field--grow">
        <label class="config-label" for="send-subject">{{ t('admin.emailSend.subject') }}</label>
        <input id="send-subject" v-model="subject" type="text" maxlength="200" :placeholder="t('admin.emailSend.subjectPh')" class="config-input" :aria-describedby="noSubject ? 'send-subject-note' : undefined" />
        <p v-if="noSubject" id="send-subject-note" class="note" data-testid="no-subject">{{ t('marketingSend.noSubject') }}</p>
      </div>
    </div>

    <Toolbar v-model:search="search" :search-placeholder="t('admin.emailSend.searchPh')">
      <template #filters>
        <select v-model="source" class="filter-select" :aria-label="t('admin.emailSend.thSource')" data-testid="source">
          <option value="">{{ t('admin.emailSend.allSources') }}</option>
          <option v-for="one in SOURCES" :key="one" :value="one">{{ t(`marketingSend.source.${one}`) }}</option>
        </select>
      </template>
    </Toolbar>

    <p class="note">{{ t('marketingSend.consentNote') }}</p>
    <div v-if="allowed.length || selected.size" class="scope" data-testid="scope">
      <span>{{ t('marketingSend.selected', { shown: selectedShown, all: allowed.length }) }}</span>
      <span v-if="selected.size > selectedShown">{{ t('marketingSend.elsewhere', { n: selected.size - selectedShown }) }}</span>
      <button v-if="selectedShown < allowed.length" type="button" class="link" data-testid="select-all" @click="selectAll">
        {{ t('marketingSend.selectAll', { n: allowed.length }) }}
      </button>
      <button v-if="selected.size" type="button" class="link" data-testid="clear" @click="selected = new Set()">{{ t('marketingSend.clear') }}</button>
    </div>

    <DataTable
      :columns="columns"
      :rows="paginated"
      row-key="email"
      :loading="loading"
      :loading-label="t('admin.emailSend.loading')"
      :empty-title="t('admin.emailSend.empty')"
    >
      <template #head-checkbox>
        <input
          type="checkbox" :checked="pageSelected" :disabled="!pageAllowed.length"
          :aria-label="t('marketingSend.selectPage')" data-testid="select-page" @change="togglePage"
        />
      </template>
      <template #cell-checkbox="{ row }">
        <input
          type="checkbox" :checked="selected.has(row.email)" :disabled="row.consent !== 'CONFIRMED'"
          :aria-label="t('marketingSend.selectOne', { email: row.email })" @change="toggle(row.email)"
        />
      </template>
      <template #cell-email="{ row }"><div class="cell-title">{{ row.email }}</div></template>
      <template #cell-consent="{ row }"><span :class="['consent', `consent--${row.consent}`]">{{ t(`marketingSend.consent.${row.consent}`) }}</span></template>
      <template #cell-discountCode="{ row }"><span class="text-sub">{{ row.discountCode || '—' }}</span></template>
      <template #cell-source="{ row }"><span class="pill pill--gray">{{ sourceName(row.source) }}</span></template>
      <template v-if="filtered.length" #footer>
        <ListPager v-model:page="page" :total-pages="totalPages" :from="(page - 1) * PER_PAGE + 1" :to="Math.min(page * PER_PAGE, filtered.length)" :total="filtered.length" />
      </template>
    </DataTable>

    <BaseModal :open="!!plan" :title="t('marketingSend.reviewTitle')" @close="cancel">
      <template v-if="plan">
        <dl class="review">
          <dt>{{ t('marketingSend.recipients') }}</dt><dd data-testid="final-count">{{ plan.recipients.length }}</dd>
          <dt>{{ t('admin.emailSend.subject') }}</dt><dd>{{ plan.subject }}</dd>
          <dt>{{ t('admin.emailSend.templateLabel') }}</dt><dd>{{ plan.templateName }}</dd>
        </dl>
        <p v-if="plan.unsubscribed || plan.unconfirmed || plan.duplicates" class="note">
          {{ t('marketingSend.excluded', { unsubscribed: plan.unsubscribed, unconfirmed: plan.unconfirmed, duplicates: plan.duplicates }) }}
        </p>
        <p v-if="plan.withoutName" class="note" data-testid="without-name">{{ t('marketingSend.withoutName', { n: plan.withoutName }) }}</p>
        <!-- An uploaded page: shown, never run. -->
        <iframe class="review-frame" sandbox="" :srcdoc="plan.html" :title="t('marketingSend.content')"></iframe>
        <p v-if="sendProblem" class="alert" role="alert">{{ sendProblem }}</p>
      </template>
      <template #footer>
        <button type="button" class="link" :disabled="sending" data-testid="cancel-send" @click="cancel">{{ t('common.cancel') }}</button>
        <button type="button" class="btn-send" :disabled="sending || !plan?.recipients.length" data-testid="confirm-send" @click="send">
          {{ sending ? t('admin.emailSend.sending') : t('marketingSend.confirm', { n: plan?.recipients.length || 0 }) }}
        </button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
/**
 * Marketing mail in two steps (AD-02): the server says exactly who gets what,
 * the admin confirms it. Only who asked for the newsletter can be picked. The
 * one id made for a review is sent with every try, so a second click, or a try
 * after a lost answer, never writes to anybody twice.
 */
import { useAdminNames } from '@/composables/useAdminNames'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import DataTable from '@/components/ui/DataTable.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Toolbar from '@/components/ui/Toolbar.vue'
import { emailTemplateService } from '@/services/emailTemplate.service'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'

const SOURCES = ['newsletter', 'legacy_discount_signup', 'contact']
const PER_PAGE = 10

const { t } = useI18n()
const { sourceName } = useAdminNames()

const columns = computed(() => [
  { key: 'checkbox', label: '' },
  { key: 'email', label: t('admin.emailSend.thEmail') },
  { key: 'consent', label: t('marketingSend.thConsent') },
  { key: 'discountCode', label: t('admin.emailSend.thDiscountCode') },
  { key: 'source', label: t('admin.emailSend.thSource') },
])

const recipients = ref([])
const templates = ref([])
const loading = ref(true)
const problem = ref('')
const done = ref('')

const templateId = ref('')
const subject = ref('')
const source = ref('')
const search = ref('')
const page = ref(1)
/** Kept across pages, sources and searches; the line above the table says how many are out of sight. */
const selected = ref(new Set())

const asList = (answer) => answer?.data ?? answer ?? []

async function loadRecipients() {
  loading.value = true
  problem.value = ''
  const asked = source.value
  try {
    const rows = asList(await emailTemplateService.getRecipients(asked || undefined))
    if (asked === source.value) recipients.value = Array.isArray(rows) ? rows : []
  } catch (e) {
    recipients.value = []
    problem.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  loadRecipients()
  try {
    const rows = asList(await emailTemplateService.listAll())
    templates.value = Array.isArray(rows) ? rows : []
  } catch (e) {
    problem.value = getErrorMessage(e)
  }
})
watch(source, () => { page.value = 1; loadRecipients() })
watch(search, () => { page.value = 1 })

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return q ? recipients.value.filter((row) => row.email.includes(q)) : recipients.value
})
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PER_PAGE)))
const paginated = computed(() => filtered.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))

const addresses = (rows) => rows.filter((row) => row.consent === 'CONFIRMED').map((row) => row.email)
const allowed = computed(() => addresses(filtered.value))
const pageAllowed = computed(() => addresses(paginated.value))
const selectedShown = computed(() => allowed.value.filter((email) => selected.value.has(email)).length)
const pageSelected = computed(() => pageAllowed.value.length > 0 && pageAllowed.value.every((email) => selected.value.has(email)))

function change(emails, on) {
  const next = new Set(selected.value)
  emails.forEach((email) => (on ? next.add(email) : next.delete(email)))
  selected.value = next
}
const toggle = (email) => change([email], !selected.value.has(email))
const togglePage = () => change(pageAllowed.value, !pageSelected.value)
const selectAll = () => change(allowed.value, true)

/** The subject the chosen template brought; anything else in the field is the admin's own. */
let brought = ''
watch(templateId, async (id) => {
  const theirs = templates.value.find((template) => template.id === id)?.subject?.trim() || ''
  const mine = subject.value.trim()
  const own = mine && mine !== brought && mine !== theirs
  brought = theirs
  // Their own words stay, unless they say the template's are to replace them.
  if (own && (!theirs || !(await confirmDialog(t('marketingSend.replaceSubject', { mine, theirs }), { confirmLabel: t('marketingSend.replace') })))) return
  subject.value = theirs
})
const noSubject = computed(() => !!templateId.value && !subject.value.trim())

const canReview = computed(() => selected.value.size > 0 && !!templateId.value && !noSubject.value)
const plan = ref(null)
const reviewing = ref(false)
const sending = ref(false)
const sendProblem = ref('')
let request = null

async function review() {
  if (!canReview.value || reviewing.value) return
  reviewing.value = true
  problem.value = ''
  done.value = ''
  sendProblem.value = ''
  request = { templateId: templateId.value, emails: [...selected.value], subject: subject.value.trim(), requestId: crypto.randomUUID() }
  try {
    const answer = await emailTemplateService.previewSend(request)
    plan.value = answer?.data ?? answer
  } catch (e) {
    problem.value = getErrorMessage(e)
  } finally {
    reviewing.value = false
  }
}

function cancel() {
  if (!sending.value) plan.value = null
}

async function send() {
  if (sending.value || !plan.value) return
  sending.value = true
  sendProblem.value = ''
  try {
    const answer = await emailTemplateService.send(request)
    const result = answer?.data ?? answer
    done.value = t('marketingSend.done', { n: (result?.queued ?? 0) + (result?.alreadyQueued ?? 0) })
    plan.value = null
    selected.value = new Set()
  } catch (e) {
    sendProblem.value = getErrorMessage(e)
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>

.header-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.selected-badge {
  padding: 6px 14px; border-radius: 999px;
  background: #eff6ff; color: #2563eb;
  font-size: 13px; font-weight: 600;
}

.btn-send {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 10px 20px; border: none; border-radius: 10px;
  background: var(--brand-main); color: var(--on-ivy);
  font-size: 14px; font-weight: 600; cursor: pointer;
  transition: background 0.2s;
}
.btn-send:hover:not(:disabled) { filter: brightness(0.95); }
.btn-send:disabled { opacity: 0.6; cursor: not-allowed; }
.btn-send--secondary { background: #7c3aed; }
.btn-send--secondary:hover:not(:disabled) { background: #6d28d9; }

/* Config bar */
.config-bar {
  display: flex; gap: 16px; padding: 16px 20px;
  background: var(--card); border: 1px solid var(--line); border-radius: 14px;
  margin-bottom: 20px; flex-wrap: wrap; align-items: flex-end;
}
.config-field { display: flex; flex-direction: column; gap: 4px; min-width: 200px; }
.config-field--grow { flex: 1; }
.config-label { font-size: 12px; font-weight: 600; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.05em; }
.config-input {
  padding: 9px 14px; border: 1px solid var(--line); border-radius: 10px;
  font-size: 14px; background: var(--card); outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.config-input:focus { border-color: var(--brand-main); box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1); }

.filter-select {
  padding: 9px 14px; border: 1px solid var(--line); border-radius: 10px;
  font-size: 14px; background: var(--card); cursor: pointer; outline: none; min-width: 160px;
}
.filter-select:focus { border-color: var(--brand-main); }

@keyframes spin { to { transform: rotate(360deg); } }

.table thead tr { background: var(--sunken); border-bottom: 1px solid var(--line); }
.table th { padding: 14px 20px; font-size: 11px; font-weight: 600; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.05em; white-space: nowrap; }
.table td { padding: 14px 20px; font-size: 14px; border-bottom: 1px solid var(--sunken); vertical-align: middle; }
.table tbody tr:last-child td { border-bottom: none; }

.th-check, .td-check { width: 48px; text-align: center; }
.th-check input, .td-check input { width: 16px; height: 16px; cursor: pointer; accent-color: var(--brand-main); }

.row-hover:hover { background: var(--sunken); }

.cell-title { font-weight: 600; color: var(--brand-main); }
.text-sub { font-size: 13px; color: var(--ink-4); }

.pill { display: inline-block; padding: 3px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; }
.pill--blue { background: #eff6ff; color: #2563eb; }
.pill--amber { background: #fffbeb; color: #d97706; }
.pill--gray { background: var(--sunken); color: var(--ink-2); }

.pagination-info strong { color: var(--ink); }
.pagination-btns { display: flex; gap: 4px; }

.pg-btn {
  padding: 6px 14px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 13px; font-weight: 500; background: var(--card); color: var(--ink-2);
  cursor: pointer; transition: all 0.15s;
}
.pg-btn:hover:not(:disabled) { background: var(--sunken); }
.pg-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.pg-btn--active { background: var(--brand-main); color: var(--on-ivy); border-color: var(--brand-main); }
.pg-btn--active:hover { background: var(--brand-dark); }

.consent { font-size: 13px; }
.consent--UNSUBSCRIBED, .consent--UNKNOWN { color: #8a4530; }
.scope { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 0 0 12px; font-size: 14px; color: var(--ink-2); }
.link { min-height: 44px; border: 0; background: none; color: var(--brand-main); text-decoration: underline; cursor: pointer; font-size: 14px; }
.alert { margin: 0 0 12px; padding: 10px 14px; border-radius: 10px; background: #fff3eb; color: #8a4530; font-size: 14px; }
.review { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 0 0 12px; font-size: 14px; }
.review dt { color: var(--ink-3); }
.review dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
.review-frame { width: 100%; height: 280px; border: 1px solid var(--line); border-radius: 10px; background: #fff; }
.note { margin: 8px 0; font-size: 13.5px; color: var(--ink-2); }

@media (max-width: 600px) {
  .config-bar { flex-direction: column; align-items: stretch; }
}
</style>
