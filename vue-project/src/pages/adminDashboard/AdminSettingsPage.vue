<template>
  <div class="admin-page">
    <PageHeader :title="t('adminSettings.title')" :subtitle="t('adminSettings.subtitle')" />

    <section class="panel">
      <h3>{{ t('adminSettings.configuration') }}</h3>
      <nav class="links" :aria-label="t('adminSettings.configuration')">
        <RouterLink v-for="link in configLinks" :key="link.key" :to="link.to" class="config-link">
          <span class="config-icon" aria-hidden="true" v-html="link.icon" />
          <span>
            <span class="config-label">{{ link.label }}</span>
            <span class="config-note">{{ link.note }}</span>
          </span>
        </RouterLink>
      </nav>
      <!--
        No "Categories" link. Event categories are a compile-time enum
        (EventCategoryEnum), not rows anybody can edit, so a link here would go
        to a screen that cannot exist. Recorded on IVY-1103 rather than shipped
        as a dead card.
      -->
    </section>

    <section class="panel">
      <h3>{{ t('adminSettings.riskWindowTitle') }}</h3>
      <p class="explain">{{ t('adminSettings.riskWindowExplain') }}</p>

      <div class="risk-form">
        <label>
          <span>{{ t('adminSettings.organization') }}</span>
          <input v-model="query" type="search" autocomplete="off" data-testid="agency-search"
            :placeholder="t('adminSettings.organizationSearch')" />
        </label>
      </div>
      <ul v-if="found.length" class="found" data-testid="agency-results">
        <li v-for="agency in found" :key="agency.id">
          <button type="button" :aria-pressed="agency.id === orgId" @click="choose(agency)">
            {{ agency.name }}<small v-if="agency.city"> · {{ agency.city }}</small>
          </button>
        </li>
      </ul>
      <p v-else-if="searched && query.trim()" class="explain">{{ t('adminSettings.organizationNone') }}</p>

      <p v-if="loading" class="explain" role="status">{{ t('adminSettings.loading') }}</p>

      <form v-if="current" class="chosen" novalidate data-testid="window-form" @submit.prevent="save">
        <h4>{{ current.name }}</h4>
        <p class="explain" data-testid="window-now">
          {{ t('adminSettings.windowNow', { days: current.riskWindowDays }) }}
          · {{ t(current.isDefault ? 'adminSettings.inherited' : 'adminSettings.own') }}
        </p>
        <div class="risk-form">
          <label>
            <span>{{ t('adminSettings.riskWindowDays') }}</span>
            <input v-model="days" type="number" min="1" max="365" step="1" data-testid="window-days"
              :aria-invalid="valid ? 'false' : 'true'" aria-describedby="window-rule" />
          </label>
          <button type="submit" :disabled="!valid || saving">
            {{ saving ? t('adminSettings.saving') : t('adminSettings.save') }}
          </button>
        </div>
        <p id="window-rule" class="explain" :class="{ wrong: !valid }">{{ t('adminSettings.windowRule') }}</p>
        <label class="flow-switch">
          <input type="checkbox" :checked="planningOn" :disabled="planningOn === null || switching" data-testid="planning-on" @change="switchPlanning($event.target)" />
          <span>{{ t('flowWatch.switch') }}<small>{{ t('flowWatch.switchHint') }}</small></span>
        </label>
      </form>

      <p v-if="saved" class="saved" role="status">{{ t('adminSettings.saved') }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </section>

    <VendorSurfacesPanel />

    <FlowPanel />
  </div>
</template>

<script setup>
/**
 * The platform's configuration desk (IVY-1103).
 *
 * <p>Two jobs: the four places settings already live, gathered so they are not
 * five sidebar entries deep, and the per-tenant at-risk window, which had an
 * endpoint and no screen — an administrator could read an agency's window from
 * the API and had nowhere to change it.
 *
 * <p>The agency is found by name in the registry (AD-09). The form appears only
 * once the server has said whose window it is, and only the newest choice may
 * fill it: a slow answer about the agency picked before is dropped.
 */
import VendorSurfacesPanel from '@/components/admin/VendorSurfacesPanel.vue'
import FlowPanel from '@/components/admin/FlowPanel.vue'
import { flowService } from '@/services/flow.service'
import PageHeader from '@/components/ui/PageHeader.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { Icons } from '@/utils/icons.js'
import { analyticsService } from '@/services/analytics.service'
import { agencyRegistryService, unwrap } from '@/services/agencyRegistry.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const route = useRoute()

const lang = computed(() => route.params.lang || 'mk')

const configLinks = computed(() => [
  {
    key: 'emailTemplates',
    icon: Icons.clipboardList,
    label: t('admin.sidebar.emailTemplates'),
    note: t('adminSettings.emailTemplatesNote'),
    to: `/${lang.value}/admin/email-templates`,
  },
  {
    key: 'invitationTemplates',
    icon: Icons.image,
    label: t('admin.sidebar.invitationTemplates'),
    note: t('adminSettings.invitationTemplatesNote'),
    to: `/${lang.value}/admin/invitation-templates`,
  },
  {
    key: 'packages',
    icon: Icons.package,
    label: t('admin.sidebar.packages'),
    note: t('adminSettings.packagesNote'),
    to: `/${lang.value}/admin/packages`,
  },
  {
    key: 'emailSend',
    icon: Icons.send,
    label: t('admin.sidebar.emailSend'),
    note: t('adminSettings.emailSendNote'),
    to: `/${lang.value}/admin/email-send`,
  },
])

const orgId = ref(String(route.query.orgId || ''))
const query = ref('')
const found = ref([])
const searched = ref(false)
/** `{ orgId, name, riskWindowDays, isDefault }` as the server has it, or null until it answers. */
const current = ref(null)
const days = ref('')
const loading = ref(false)
const saving = ref(false)
const saved = ref(false)
const error = ref('')

const valid = computed(() => {
  const value = Number(days.value)
  return days.value !== '' && Number.isInteger(value) && value >= 1 && value <= 365
})

let searchTurn = 0
let timer = null
watch(query, () => {
  clearTimeout(timer)
  timer = setTimeout(search, 300)
})
onBeforeUnmount(() => clearTimeout(timer))

async function search() {
  const turn = ++searchTurn
  const q = query.value.trim()
  if (!q) {
    found.value = []
    searched.value = false
    return
  }
  try {
    const page = unwrap(await agencyRegistryService.page({ q, size: 8 }))
    if (turn !== searchTurn) return
    found.value = page?.content || []
    searched.value = true
  } catch (e) {
    if (turn !== searchTurn) return
    found.value = []
    error.value = getErrorMessage(e)
  }
}

/** Every choice, and nothing older than it, decides what the form shows. */
let choice = 0

function choose(agency) {
  orgId.value = agency.id
  return load()
}

onMounted(() => (orgId.value ? load() : null))

/** Planning without an invitation for the chosen agency; null, and the box disabled, until the server has said (AG-129). */
const planningOn = ref(null)
const switching = ref(false)

async function loadPlanning(turn) {
  planningOn.value = null
  const answer = unwrap(await flowService.agency(orgId.value))
  if (turn === choice) planningOn.value = answer.on
}

async function switchPlanning(box) {
  const turn = choice
  const wanted = box.checked
  switching.value = true
  error.value = ''
  saved.value = false
  try {
    const answer = unwrap(await flowService.setAgency(orgId.value, wanted))
    if (turn !== choice) return
    planningOn.value = answer.on
    saved.value = true
  } catch (e) {
    box.checked = !wanted
    if (turn === choice) error.value = getErrorMessage(e)
  } finally {
    switching.value = false
  }
}

function show(answer) {
  current.value = answer
  days.value = answer.riskWindowDays
}

async function load() {
  const turn = ++choice
  current.value = null
  days.value = ''
  error.value = ''
  saved.value = false
  saving.value = false
  loading.value = true
  try {
    const answer = unwrap(await analyticsService.riskWindow(orgId.value))
    if (turn === choice) show(answer)
    // By itself: the window does not wait for it, and stays usable without it.
    if (turn === choice) loadPlanning(turn).catch(() => {})
  } catch (e) {
    if (turn === choice) error.value = getErrorMessage(e)
  } finally {
    if (turn === choice) loading.value = false
  }
}

async function save() {
  if (!valid.value || saving.value) return
  const turn = choice
  error.value = ''
  saved.value = false
  saving.value = true
  try {
    const answer = unwrap(await analyticsService.setRiskWindow(orgId.value, Number(days.value)))
    if (turn !== choice) return
    show(answer)
    saved.value = true
  } catch (e) {
    if (turn === choice) error.value = getErrorMessage(e)
  } finally {
    if (turn === choice) saving.value = false
  }
}
</script>

<style scoped>

.page-subtitle { font-size: 14px; color: var(--ink-3); margin: 4px 0 0; }

.panel {
  background: var(--card); border: 1px solid var(--line); border-radius: 14px;
  padding: 20px; margin-bottom: 18px;
}
.panel h3 { margin: 0 0 12px; font-size: 16px; font-weight: 700; }
.explain { color: var(--ink-3); font-size: 13px; margin: 0 0 14px; }

.links { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.config-link {
  display: flex; gap: 10px; align-items: flex-start;
  padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px;
  text-decoration: none; color: inherit; background: var(--card);
  transition: border-color 120ms ease;
}
.config-link:hover { border-color: var(--brand-main); }
.config-link:focus-visible { outline: 2px solid var(--brand-main); outline-offset: 2px; }
.config-icon { display: inline-flex; color: var(--brand-main); }
.config-icon :deep(svg) { width: 20px; height: 20px; }
.config-label { display: block; font-weight: 600; font-size: 14px; }
.config-note { display: block; font-size: 12px; color: var(--ink-4); margin-top: 2px; }

.risk-form { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
.risk-form label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 600; color: var(--ink-2); }
.risk-form input {
  padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 14px; min-width: 240px;
}
.risk-form input[type="number"] { min-width: 120px; }
.risk-form button {
  padding: 9px 18px; border: none; border-radius: 8px;
  background: var(--brand-main); color: var(--on-ivy); font-size: 14px; font-weight: 600; cursor: pointer;
}
.risk-form button:disabled { opacity: 0.5; cursor: not-allowed; }

.found { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.found button {
  min-height: 44px; padding: 8px 14px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--card); color: var(--ink-2); font-size: 14px; cursor: pointer; text-align: left;
}
.found button[aria-pressed="true"] { border-color: var(--brand-main); font-weight: 600; }
.chosen { margin-top: 18px; }
.chosen h4 { margin: 0 0 4px; font-size: 15px; font-weight: 700; }
.flow-switch { display: flex; gap: 10px; align-items: flex-start; min-height: 44px; margin: 16px 0 12px; font-size: 14px; }
.flow-switch input { width: 20px; height: 20px; flex: none; }
.flow-switch small { display: block; color: var(--ink-3); font-size: 12.5px; }
.chosen .wrong { color: #dc2626; }
.saved { margin-top: 12px; color: #059669; font-size: 13px; font-weight: 500; }
.error {
  margin-top: 12px; padding: 8px 12px; background: #fef2f2; border: 1px solid #fecaca;
  border-radius: 8px; color: #dc2626; font-size: 13px; font-weight: 500;
}

@media (max-width: 600px) {
  .risk-form input { min-width: 0; width: 100%; }
  .risk-form label { width: 100%; }
}
</style>
