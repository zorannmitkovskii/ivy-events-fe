<template>
  <div class="admin-page">
    <PageHeader :title="title" :subtitle="subtitle">
      <template #actions>
        <slot name="header-actions" />
        <button class="btn-create" @click="openCreate">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
          {{ t('userDirectory.create') }}
        </button>
      </template>
    </PageHeader>

    <!-- Toolbar -->
    <Toolbar v-model:search="searchQuery" :search-placeholder="t('userDirectory.search')">
      <template #filters>
        <select v-model="roleFilter" class="filter-select" :aria-label="t('userDirectory.allRoles')">
        <option value="">{{ t('userDirectory.allRoles') }}</option>
        <option v-for="role in roleOptions" :key="role" :value="role">{{ roleLabel(role) }}</option>
        </select>
        <select v-if="showPackages" v-model="packageFilter" class="filter-select" :aria-label="t('userDirectory.allPackages')">
        <option value="">{{ t('userDirectory.allPackages') }}</option>
        <option v-for="pt in packageTypeOptions" :key="pt" :value="pt">{{ pt }}</option>
        </select>
      </template>
    </Toolbar>

    <!--
      Loading and a failed load are both the table's own states now. A failed
      load is stated, never rendered as an empty table: "no users found" under
      a backend that refused the request reads as "you have no team", which is
      a different and far more alarming thing than "we could not ask".
    -->

    <!-- Bulk Actions -->
    <Transition name="bulk-fade">
      <div v-if="selected.size > 0" class="bulk-bar">
        <span class="bulk-count">{{ t('userDirectory.selected', { count: selected.size }) }}</span>
        <button class="bulk-btn bulk-btn--danger" :disabled="deleting" data-testid="bulk-delete" @click="bulkDelete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          {{ t('userDirectory.delete') }}
        </button>
        <button class="bulk-btn" @click="clearSelection">{{ t('userDirectory.clear') }}</button>
      </div>
    </Transition>

    <p v-if="actionError" class="form-error" role="alert">{{ actionError }}</p>

    <DataTable
      :columns="columns"
      :rows="paginated"
      row-key="id"
      :loading="loading"
      :loading-label="t('userDirectory.loading')"
      :error="loadError"
      :error-title="t('userDirectory.loadFailedTitle')"
      :empty-title="t('userDirectory.empty')"
      :row-class="(row) => (selected.has(row.id) ? 'row-selected' : null)"
    >
      <template #head-check>
        <input type="checkbox" :checked="allPageSelected" :indeterminate="somePageSelected" @change="toggleAllPage" />
      </template>

      <template #cell-check="{ row }">
        <input
          type="checkbox" :checked="selected.has(row.id)" :disabled="isProtected(row) || leavesByHandover(row)"
          :title="isProtected(row) ? t('userDirectory.protected') : undefined"
          :aria-label="nameOf(row)" @change="toggleRow(row)"
        />
      </template>

      <template #cell-user="{ row }">
        <div class="cell-main">
          <div class="avatar" :class="avatarColor(row)">
            {{ initials(row) }}
          </div>
          <div>
            <div class="cell-title">{{ row.firstName }} {{ row.lastName }}</div>
            <div class="text-sub">{{ row.email || '—' }}</div>
          </div>
        </div>
      </template>

      <template #cell-role="{ row }">
        <span class="pill" :class="getRolePillClass(row)">{{ displayRole(row) }}</span>
      </template>

      <template #cell-package="{ row }">
        <template v-if="row.packages && row.packages.length">
          <span v-for="pt in row.packages" :key="pt" class="pill pill--gray pill--gap">{{ packageName(pt) }}</span>
        </template>
        <span v-else class="pill pill--gray">{{ packageName(row.packageType) }}</span>
      </template>

      <template #cell-status="{ row }">
        <StatusPill :tone="row.active !== false ? 'ok' : 'error'">
          {{ row.active !== false ? t('userDirectory.active') : t('userDirectory.inactive') }}
        </StatusPill>
      </template>

      <template #cell-actions="{ row }">
        <div class="actions">
          <button class="action-btn action-btn--edit" @click="openEdit(row)" :title="t('userDirectory.edit')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button v-if="leavesByHandover(row)" class="text-action" type="button" :aria-label="`${t('deactivateMember.confirm')}: ${nameOf(row)}`" data-testid="user-deactivate" @click="emit('deactivate', { id: row.id, name: nameOf(row) })">{{ t('deactivateMember.confirm') }}</button>
          <button v-else-if="!isProtected(row)" class="action-btn action-btn--danger" @click="remove(row)" :title="t('userDirectory.delete')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </template>

      <template v-if="users.length > 0" #footer>
        <ListPager v-model:page="page" :total-pages="totalPages" :from="startIndex" :to="endIndex" :total="users.length" :more="hasMore" />
      </template>
    </DataTable>

    <!-- Create/Edit Dialog -->
    <div v-if="dialogOpen" class="dialog-overlay" @click.self="closeDialog">
      <div class="dialog">
        <div class="dialog-header">
          <h3>{{ editingId ? t('userDirectory.editUser') : t('userDirectory.createUser') }}</h3>
          <button class="dialog-close" @click="closeDialog">&times;</button>
        </div>

        <div class="dialog-body">
          <p v-if="userLoading" class="form-loading" role="status">{{ t('userDirectory.loading') }}</p>
          <!-- Closed until the user has arrived: what was ticked before that was
               overwritten by the answer, or saved over the roles they hold. -->
          <fieldset class="form-grid" :disabled="!formReady">
            <div class="form-group">
              <label>{{ t('userDirectory.firstName') }} <span class="req">*</span></label>
              <input v-model="form.firstName" type="text" :placeholder="t('userDirectory.placeholders.firstName')" class="form-input" />
            </div>
            <div class="form-group">
              <label>{{ t('userDirectory.lastName') }} <span class="req">*</span></label>
              <input v-model="form.lastName" type="text" :placeholder="t('userDirectory.placeholders.lastName')" class="form-input" />
            </div>
            <div class="form-group form-group--full">
              <label>{{ t('userDirectory.email') }} <span class="req">*</span></label>
              <input v-model="form.email" type="email" :placeholder="t('userDirectory.placeholders.email')" class="form-input" />
            </div>
            <div class="form-group form-group--full">
              <label>{{ t('userDirectory.roles') }} <span class="req">*</span></label>
              <div class="checkbox-group checkbox-group--wrap">
                <label v-for="role in roleOptions" :key="role" class="check-label" :title="role">
                  <input type="checkbox" :value="role" v-model="form.roles" />
                  <span>{{ roleLabel(role) }}</span>
                </label>
              </div>
            </div>
            <!-- An agency role is a seat in one agency, a vendor role a job at one
                 vendor: without the link the account signs in to a workspace
                 that has nothing to show it. -->
            <div v-if="needsAgency" class="form-group form-group--full" data-testid="link-agency">
              <label>{{ t('userDirectory.links.agency') }} <span class="req">*</span></label>
              <div v-if="isAgencyOwner" class="link-mode">
                <label class="check-label">
                  <input v-model="form.orgMode" type="radio" value="existing" />
                  <span>{{ t('userDirectory.links.existingAgency') }}</span>
                </label>
                <label class="check-label">
                  <input v-model="form.orgMode" type="radio" value="new" />
                  <span>{{ t('userDirectory.links.newAgency') }}</span>
                </label>
              </div>
              <input
                v-if="isAgencyOwner && form.orgMode === 'new'"
                v-model="form.newOrganizationName"
                type="text"
                maxlength="120"
                class="form-input"
                :placeholder="t('userDirectory.links.newAgencyPlaceholder')"
              />
              <select v-else v-model="form.orgId" class="form-input">
                <option value="">{{ t('userDirectory.links.chooseAgency') }}</option>
                <option v-for="agency in agencies" :key="agency.id" :value="agency.id">
                  {{ agency.name }}{{ agency.ownerEmail ? ` (${agency.ownerEmail})` : '' }}
                </option>
              </select>
            </div>
            <div v-if="needsVendor" class="form-group form-group--full" data-testid="link-vendor">
              <label>{{ t('userDirectory.links.vendor') }} <span class="req">*</span></label>
              <input
                v-model="vendorSearch"
                type="text"
                class="form-input event-search-input"
                :placeholder="t('userDirectory.links.searchVendors')"
              />
              <select v-model="form.vendorId" class="form-input">
                <option value="">{{ t('userDirectory.links.chooseVendor') }}</option>
                <option v-for="vendor in filteredVendors" :key="vendor.id" :value="vendor.id">
                  {{ vendor.name }}{{ vendor.type ? ` — ${vendor.type}` : '' }}
                </option>
              </select>
              <p v-if="form.roles.includes('VENDOR')" class="link-hint">{{ t('userDirectory.links.ownerHint') }}</p>
            </div>
            <div v-if="showPackages" class="form-group">
              <label>{{ t('userDirectory.packageTypes') }}</label>
              <div class="checkbox-group checkbox-group--wrap">
                <label v-for="pt in packageTypeOptions" :key="pt" class="check-label">
                  <input type="checkbox" :value="pt" v-model="form.packageTypes" />
                  <span>{{ pt }}</span>
                </label>
              </div>
            </div>
            <div class="form-group form-group--full">
              <label>{{ t('userDirectory.events') }}</label>
              <input
                v-model="eventSearch"
                type="text"
                :placeholder="t('userDirectory.searchEvents')"
                class="form-input event-search-input"
              />
              <div class="checkbox-group checkbox-group--wrap checkbox-group--scroll">
                <label v-for="ev in filteredEvents" :key="ev.id" class="check-label">
                  <input type="checkbox" :value="ev.id" v-model="form.eventIds" />
                  <span>{{ ev.name || t('userDirectory.unnamed') }} — {{ kindName(ev.categoryType) }}</span>
                </label>
                <span v-if="eventSearch.length >= 3 && filteredEvents.length === 0" class="no-results">
                  {{ t('userDirectory.noEvents') }}
                </span>
              </div>
            </div>
          </fieldset>
        </div>

        <!-- Outside the scrolling body: a refusal for a field at the top was
             written at the bottom of a long form, out of sight. -->
        <p v-if="formError" class="form-error form-error--pinned" role="alert">{{ formError }}</p>

        <div class="dialog-footer">
          <button class="btn-cancel" @click="closeDialog">{{ t('userDirectory.cancel') }}</button>
          <button class="btn-save" :disabled="saving || !formReady" @click="save">
            {{ saving ? t('userDirectory.saving') : (editingId ? t('userDirectory.update') : t('userDirectory.createAction')) }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * The user table, for whoever is allowed to manage users (IVY-1203).
 *
 * <p>Lifted out of {@code AdminUsersPage} when the agency console got the same
 * screen. It is the same endpoints in both places — {@code /v1/api/admin/users}
 * accepts ORG_ADMIN since IVY-1203 and narrows the answer to the caller's own
 * organization — so what differs between the two callers is presentation, and
 * that is what the props carry: which roles may be handed out, and whether
 * platform packages are part of the picture at all.
 *
 * <p>The scope is deliberately <b>not</b> a prop. A page cannot ask for another
 * organization's users by passing a different value, because there is no value
 * to pass: the server reads it from the token.
 */
import { useAdminNames } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import Toolbar from '@/components/ui/Toolbar.vue'
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import DataTable from '@/components/ui/DataTable.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import { useI18n } from 'vue-i18n'
import { getAdminUsersPage, getAdminUser, createAdminUser, updateAdminUser, deleteUser, getAllAgencies } from '@/services/userService'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import { eventsService } from '@/services/events.service'
import { getErrorMessage } from '@/services/apiError'
import { PackageTypeEnum } from '@/enums/PackageType'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  /** Which roles this caller may filter by and hand out. */
  roleOptions: { type: Array, default: () => ['ADMIN', 'AGENCY_MEMBER', 'USER'] },
  /** Commercial packages are a platform concern; an agency has no use for them. */
  showPackages: { type: Boolean, default: false },
  /** Roles whose holders this caller must not delete. */
  protectedRoles: { type: Array, default: () => ['ADMIN'] },
  /** Whose holders are not deleted but leave through `deactivate`, with their work handed over (AG-55). */
  handoverRoles: { type: Array, default: () => [] },
  /** What a newly opened create dialog starts with. */
  defaultRoles: { type: Array, default: () => ['USER'] },
  /**
   * The platform administrator's editor: agency and vendor roles ask which
   * agency or vendor, and send the link with the roles. An agency owner's team
   * screen leaves it off — their organization is the only one.
   */
  linkRoles: { type: Boolean, default: false }
})

/**
 * The package column only exists on the platform directory; the agency team
 * screen has no packages to show, so the column is dropped rather than
 * rendered empty.
 */
const columns = computed(() => [
  { key: 'check', label: '', width: '44px' },
  { key: 'user', label: t('userDirectory.user') },
  { key: 'role', label: t('userDirectory.role') },
  ...(props.showPackages ? [{ key: 'package', label: t('userDirectory.package') }] : []),
  { key: 'status', label: t('userDirectory.status') },
  { key: 'actions', label: t('userDirectory.actions'), align: 'right' },
])

const emit = defineEmits(['deactivate'])
const { t } = useI18n()
const { packageName, kindName } = useAdminNames()

/** A role by its name in the page's language; the code itself stays on hover. */
function roleLabel(role) {
  const key = `userDirectory.roleLabels.${role}`
  const label = t(key)
  return label === key ? role : label
}

const packageTypeOptions = Object.values(PackageTypeEnum)

const users = ref([])
const loading = ref(true)
const loadError = ref('')
const allEvents = ref([])
const eventSearch = ref('')

const filteredEvents = computed(() => {
  if (eventSearch.value.length < 3) return allEvents.value
  const q = eventSearch.value.toLowerCase()
  return allEvents.value.filter(ev =>
    (ev.name || '').toLowerCase().includes(q) ||
    (ev.categoryType || '').toLowerCase().includes(q)
  )
})

async function fetchEvents() {
  try {
    const data = await eventsService.getAll()
    allEvents.value = Array.isArray(data) ? data : []
  } catch {
    allEvents.value = []
  }
}

/**
 * The search and the filters are the server's, and the list comes in parts:
 * the first one here, the next when somebody pages past what is loaded.
 */
const hasMore = ref(false)
let nextFirst = 0
/** Only the latest question may fill the table; a slow earlier one is dropped. */
let listRequest = 0
/** The server refuses a longer search. */
const MAX_SEARCH = 100

function listParams() {
  const params = {}
  const text = searchQuery.value.trim().slice(0, MAX_SEARCH)
  if (text) params.search = text
  if (roleFilter.value) params.role = roleFilter.value
  if (props.showPackages && packageFilter.value) params.packageType = packageFilter.value
  return params
}

async function loadUsers(first) {
  const request = ++listRequest
  loading.value = true
  loadError.value = ''
  try {
    let loaded = first === 0 ? [] : users.value
    let more = true
    // A filtered part can be shorter than the page that asked for it.
    while (more && loaded.length < page.value * perPage) {
      const answer = await getAdminUsersPage(listParams(), first)
      if (request !== listRequest) return
      loaded = [...loaded, ...answer.items]
      first = answer.nextFirst
      more = answer.hasMore
    }
    users.value = loaded
    nextFirst = first
    hasMore.value = more
    page.value = Math.min(page.value, totalPages.value)
  } catch (e) {
    if (request !== listRequest) return
    loadError.value = `${t('userDirectory.loadFailed')} ${getErrorMessage(e)}`
    users.value = []
    hasMore.value = false
  } finally {
    if (request === listRequest) loading.value = false
  }
}

const fetchUsers = () => loadUsers(0)

/** One row fewer on the server too, so the next part starts one earlier. */
function dropUser(id) {
  users.value = users.value.filter(u => u.id !== id)
  nextFirst = Math.max(0, nextFirst - 1)
  page.value = Math.min(page.value, totalPages.value)
}

onMounted(fetchUsers)

/* ---- filters ---- */
const searchQuery = ref('')
const roleFilter = ref('')
const packageFilter = ref('')

/** Long enough to finish a word, short enough not to be noticed. */
const SEARCH_DELAY_MS = 300
let searchTimer = null

function reload() {
  clearTimeout(searchTimer)
  page.value = 1
  fetchUsers()
}

watch([roleFilter, packageFilter], reload)
watch(searchQuery, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(reload, SEARCH_DELAY_MS)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

/* ---- pagination ---- */
const page = ref(1)
const perPage = 10

/** One page past the loaded ones while the server has more: opening it loads them. */
const totalPages = computed(() => Math.max(1, Math.ceil(users.value.length / perPage) + (hasMore.value ? 1 : 0)))
const paginated = computed(() =>
  users.value.slice((page.value - 1) * perPage, page.value * perPage)
)
const startIndex = computed(() =>
  users.value.length === 0 ? 0 : (page.value - 1) * perPage + 1
)
const endIndex = computed(() =>
  Math.min(page.value * perPage, users.value.length)
)

watch(page, (now) => {
  if (hasMore.value && !loading.value && now * perPage > users.value.length) loadUsers(nextFirst)
})


/* ---- selection ---- */
const selected = ref(new Set())

function toggleRow(user) {
  if (isProtected(user)) return
  const s = new Set(selected.value)
  if (s.has(user.id)) s.delete(user.id); else s.add(user.id)
  selected.value = s
}

/** The accounts of this page that may be acted on: an administrator is no part of "all". */
const selectable = computed(() => paginated.value.filter(r => !isProtected(r) && !leavesByHandover(r)))

const allPageSelected = computed(() =>
  selectable.value.length > 0 && selectable.value.every(r => selected.value.has(r.id))
)

const somePageSelected = computed(() =>
  !allPageSelected.value && paginated.value.some(r => selected.value.has(r.id))
)

function toggleAllPage() {
  const s = new Set(selected.value)
  if (allPageSelected.value) {
    paginated.value.forEach(r => s.delete(r.id))
  } else {
    selectable.value.forEach(r => s.add(r.id))
  }
  selected.value = s
}

function clearSelection() {
  selected.value = new Set()
}

/** A search changes the rows on screen: only who is still listed can be named, so only they are deleted. */
watch(users, (rows) => {
  const listed = new Set(rows.map(r => r.id))
  if ([...selected.value].some(id => !listed.has(id))) {
    selected.value = new Set([...selected.value].filter(id => listed.has(id)))
  }
})

const NAMED = 5
const deleting = ref(false)
const actionError = ref('')

function nameOf(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || '—'
}

async function bulkDelete() {
  const chosen = users.value.filter(u => selected.value.has(u.id) && !isProtected(u))
  if (!chosen.length || deleting.value) return
  const more = chosen.length - NAMED
  const names = chosen.slice(0, NAMED).map(nameOf).join(', ') + (more > 0 ? ` ${t('userDirectory.andMore', { n: more })}` : '')
  if (!(await confirmDialog(t('userDirectory.confirmBulkDelete', { n: chosen.length, names }), { danger: true, confirmLabel: t('userDirectory.delete') }))) return
  await deleteAll(chosen)
}

/** Who the server refused stays listed, selected and named with the reason. */
async function deleteAll(chosen) {
  deleting.value = true
  actionError.value = ''
  const refused = []
  for (const user of chosen) {
    try {
      await deleteUser(user.id)
      dropUser(user.id)
    } catch (e) {
      refused.push({ user, reason: getErrorMessage(e) })
    }
  }
  selected.value = new Set(refused.map(r => r.user.id))
  if (refused.length) {
    actionError.value = `${t('userDirectory.deleteFailed')} ${refused.map(r => `${nameOf(r.user)}: ${r.reason}`).join('; ')}`
  }
  deleting.value = false
}

/* ---- helpers ---- */
const avatarColors = ['avatar--indigo', 'avatar--teal', 'avatar--rose', 'avatar--amber']

function initials(user) {
  const f = (user.firstName || '')[0] || ''
  const l = (user.lastName || '')[0] || ''
  return (f + l).toUpperCase() || '?'
}

function avatarColor(user) {
  const hash = (user.id || 0) % avatarColors.length
  return avatarColors[hash]
}

function rolesOf(user) {
  return Array.isArray(user.roles) ? user.roles : (user.role ? [user.role] : [])
}

function displayRole(user) {
  const roles = rolesOf(user)
  return roles.length ? roles.map(roleLabel).join(', ') : '—'
}

function getRolePillClass(user) {
  const roles = rolesOf(user)
  if (roles.includes('ADMIN')) return 'pill--purple'
  if (roles.includes('AGENCY')) return 'pill--purple'
  if (roles.includes('AGENCY_MEMBER')) return 'pill--teal'
  if (roles.includes('VENDOR')) return 'pill--amber'
  if (roles.includes('VENDOR_MEMBER')) return 'pill--rose'
  return 'pill--blue'
}

/* ---- agency and vendor links (platform administrator only) ---- */
const AGENCY_ROLES = ['AGENCY', 'AGENCY_MEMBER']
const VENDOR_ROLES = ['VENDOR', 'VENDOR_MEMBER']

const agencies = ref([])
const vendors = ref([])
const vendorSearch = ref('')

const needsAgency = computed(() => props.linkRoles && form.value.roles.some(role => AGENCY_ROLES.includes(role)))
const needsVendor = computed(() => props.linkRoles && form.value.roles.some(role => VENDOR_ROLES.includes(role)))
/** Only a new owner may bring a new agency; an organizer joins an existing one. */
const isAgencyOwner = computed(() => form.value.roles.includes('AGENCY'))

const filteredVendors = computed(() => {
  const q = vendorSearch.value.trim().toLowerCase()
  const sorted = [...vendors.value].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'mk'))
  if (!q) return sorted
  // The chosen one stays listed, so a search never hides what is selected.
  return sorted.filter(v => v.id === form.value.vendorId || String(v.name || '').toLowerCase().includes(q))
})

async function fetchLinkOptions() {
  if (!props.linkRoles) return
  const [agencyList, vendorList] = await Promise.all([
    getAllAgencies().catch(() => []),
    vendorApplicationService.allVendors().then(r => r?.data ?? r ?? []).catch(() => []),
  ])
  agencies.value = Array.isArray(agencyList) ? agencyList : []
  vendors.value = Array.isArray(vendorList) ? vendorList : []
}

/** Mirrors the server's rules, so the common mistakes are named before a round trip. */
function linkError() {
  if (!props.linkRoles) return ''
  if (needsAgency.value && needsVendor.value) return t('userDirectory.links.agencyAndVendor')
  if (needsAgency.value) {
    const wantsNew = isAgencyOwner.value && form.value.orgMode === 'new'
    if (wantsNew ? !form.value.newOrganizationName.trim() : !form.value.orgId) return t('userDirectory.links.agencyRequired')
  }
  if (needsVendor.value && !form.value.vendorId) return t('userDirectory.links.vendorRequired')
  return ''
}

/** The link fields the server reads, set only for the roles that need them. */
function linkPayload() {
  if (!props.linkRoles) return {}
  const wantsNew = needsAgency.value && isAgencyOwner.value && form.value.orgMode === 'new'
  return {
    orgId: needsAgency.value && !wantsNew ? form.value.orgId || null : null,
    newOrganizationName: wantsNew ? form.value.newOrganizationName.trim() : null,
    vendorId: needsVendor.value ? form.value.vendorId || null : null,
  }
}

/** Somebody this caller may see but must not remove — an owner, an administrator. */
function isProtected(user) {
  return rolesOf(user).some(role => props.protectedRoles.includes(role))
}

/* ---- dialog ---- */
const dialogOpen = ref(false)
const editingId = ref(null)
const saving = ref(false)
const formError = ref('')

const defaultForm = () => ({
  firstName: '',
  lastName: '',
  email: '',
  roles: [...props.defaultRoles],
  packageTypes: [],
  eventIds: [],
  orgMode: 'existing',
  orgId: '',
  newOrganizationName: '',
  vendorId: ''
})

const form = ref(defaultForm())

/** The user being edited is still on the way. */
const userLoading = ref(false)
/** False while they are, and after a failed load: saving then would write the defaults over their roles. */
const formReady = ref(true)
/** The answer for a dialog that was closed, or opened for somebody else, is dropped. */
let userRequest = 0

function openCreate() {
  userRequest++
  userLoading.value = false
  formReady.value = true
  editingId.value = null
  form.value = defaultForm()
  formError.value = ''
  eventSearch.value = ''
  vendorSearch.value = ''
  dialogOpen.value = true
  fetchEvents()
  fetchLinkOptions()
}

async function openEdit(user) {
  const request = ++userRequest
  userLoading.value = true
  formReady.value = false
  editingId.value = user.id
  formError.value = ''
  eventSearch.value = ''
  vendorSearch.value = ''
  form.value = defaultForm()
  dialogOpen.value = true
  fetchEvents()
  fetchLinkOptions()

  try {
    const full = await getAdminUser(user.id)
    if (request !== userRequest) return
    form.value = {
      firstName: full.firstName || '',
      lastName: full.lastName || '',
      email: full.email || '',
      roles: Array.isArray(full.roles) ? [...full.roles] : (full.role ? [full.role] : [...props.defaultRoles]),
      packageTypes: Array.isArray(full.packages) ? [...full.packages] : (full.packageType ? [full.packageType] : []),
      eventIds: Array.isArray(full.eventIds) ? [...full.eventIds] : (full.eventId ? [full.eventId] : []),
      orgMode: 'existing',
      orgId: full.orgId || '',
      newOrganizationName: '',
      vendorId: full.vendorId || ''
    }
    formReady.value = true
  } catch {
    if (request === userRequest) formError.value = t('userDirectory.loadUserFailed')
  } finally {
    if (request === userRequest) userLoading.value = false
  }
}

function closeDialog() {
  userRequest++
  dialogOpen.value = false
  editingId.value = null
  formError.value = ''
}

async function save() {
  if (!formReady.value) return
  formError.value = ''

  if (!form.value.firstName.trim()) { formError.value = t('userDirectory.firstNameRequired'); return }
  if (!form.value.lastName.trim()) { formError.value = t('userDirectory.lastNameRequired'); return }
  if (!form.value.email.trim()) { formError.value = t('userDirectory.emailRequired'); return }
  if (!form.value.roles.length) { formError.value = t('userDirectory.roleRequired'); return }
  const missingLink = linkError()
  if (missingLink) { formError.value = missingLink; return }

  const packageTypes = props.showPackages ? form.value.packageTypes : []

  const payload = {
    firstName: form.value.firstName.trim(),
    lastName: form.value.lastName.trim(),
    email: form.value.email.trim(),
    roles: form.value.roles,
    packages: editingId.value ? packageTypes : (packageTypes.length ? packageTypes : null),
    eventIds: editingId.value ? form.value.eventIds : (form.value.eventIds.length ? form.value.eventIds : null),
    ...linkPayload()
  }

  saving.value = true
  try {
    if (editingId.value) {
      await updateAdminUser(editingId.value, payload)
    } else {
      await createAdminUser(payload)
    }
    closeDialog()
    await fetchUsers()
  } catch (e) {
    formError.value = getErrorMessage(e) || t('userDirectory.saveFailed')
  } finally {
    saving.value = false
  }
}

/* ---- delete ---- */
function leavesByHandover(user) {
  return !isProtected(user) && rolesOf(user).some(role => props.handoverRoles.includes(role))
}

async function remove(user) {
  if (isProtected(user)) return
  if (!(await confirmDialog(t('userDirectory.confirmDelete', { name: nameOf(user) }), { danger: true, confirmLabel: t('userDirectory.delete') }))) return
  actionError.value = ''
  try {
    await deleteUser(user.id)
    dropUser(user.id)
  } catch (e) {
    actionError.value = `${t('userDirectory.deleteFailed')} ${nameOf(user)}: ${getErrorMessage(e)}`
  }
}

/** A page that frames the directory may offer "create" from its own header. */
defineExpose({ openCreate, reload })
</script>

<style scoped>
/* ---- Bulk bar ---- */
.bulk-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  background: var(--sunken);
  border: 1px solid var(--line);
  border-radius: 10px;
  margin-bottom: 16px;
}
.bulk-count { font-size: 13px; font-weight: 600; color: var(--ink-2); }
.bulk-btn {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 6px 14px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 13px; font-weight: 500; background: var(--card); color: var(--ink-2);
  cursor: pointer; transition: all 0.15s;
}
.bulk-btn:hover { background: var(--sunken); }
.bulk-btn--danger { color: #dc2626; border-color: #fecaca; }
.bulk-btn--danger:hover { background: #fef2f2; }

.bulk-fade-enter-active, .bulk-fade-leave-active { transition: opacity 0.2s, transform 0.2s; }
.bulk-fade-enter-from, .bulk-fade-leave-to { opacity: 0; transform: translateY(-8px); }

/* ---- Selection ---- */
.th-check, .td-check { width: 40px; text-align: center; }
.th-check input, .td-check input { width: 16px; height: 16px; cursor: pointer; accent-color: var(--brand-main); }
.row-selected { background: #f0f4ff !important; }

.admin-page { max-width: 1200px; }

.page-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; gap: 16px; flex-wrap: wrap; }
.page-title { font-size: 24px; font-weight: 700; color: var(--neutral-900); margin: 0; }
/* Was var(--ink-3) — 4.37:1, just under the floor. */
.page-subtitle { font-size: 14px; color: var(--ink-2); margin: 4px 0 0; }

.btn-create {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 10px 20px; border: none; border-radius: 10px;
  background: var(--brand-main); color: var(--on-ivy);
  font-size: 14px; font-weight: 600; cursor: pointer;
  transition: background 0.2s;
}
.btn-create:hover { background: var(--brand-dark); }

.header-actions { display: flex; gap: 10px; flex-wrap: wrap; }

.search-input {
  width: 100%; padding: 9px 14px 9px 38px;
  border: 1px solid var(--line); border-radius: 10px;
  font-size: 14px; background: var(--card); outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.search-input:focus { border-color: var(--brand-main); box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1); }

.filter-select {
  padding: 9px 14px; border: 1px solid var(--line); border-radius: 10px;
  font-size: 14px; background: var(--card); cursor: pointer; outline: none; min-width: 140px;
}
.filter-select:focus { border-color: var(--brand-main); }

.loading { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 60px 0; color: var(--ink-2); font-size: 14px; }
.spinner { width: 20px; height: 20px; border: 2.5px solid var(--line); border-top-color: var(--brand-main); border-radius: 50%; animation: spin 0.6s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.load-error {
  padding: 12px 16px; background: #fef2f2; border: 1px solid #fecaca;
  border-radius: 10px; color: #dc2626; font-size: 14px; font-weight: 500;
}

.table-card { background: var(--card); border-radius: 14px; border: 1px solid var(--line); box-shadow: 0 1px 3px rgba(0,0,0,0.04); overflow: hidden; }
.table-wrap { overflow-x: auto; }

.table { width: 100%; border-collapse: collapse; text-align: left; }
.table thead tr { background: var(--sunken); border-bottom: 1px solid var(--line); }
.table th { padding: 14px 20px; font-size: 11px; font-weight: 600; color: var(--ink-2); text-transform: uppercase; letter-spacing: 0.05em; white-space: nowrap; }
.th-right { text-align: right; }
.table td { padding: 14px 20px; font-size: 14px; border-bottom: 1px solid var(--sunken); vertical-align: middle; }
.table tbody tr:last-child td { border-bottom: none; }

.row-hover { transition: background 0.15s; }
.row-hover:hover { background: var(--sunken); }
.empty { text-align: center; color: #556070; padding: 40px 20px !important; }

.cell-main { display: flex; align-items: center; gap: 12px; }

.avatar {
  width: 38px; height: 38px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700; color: #fff; flex-shrink: 0;
  letter-spacing: 0.02em;
}
.avatar--indigo { background: #4f46e5; }
.avatar--teal { background: #0d9488; }
.avatar--rose { background: #e11d48; }
.avatar--amber { background: #d97706; }

.cell-title { font-weight: 600; color: var(--brand-main); }
/* Was var(--ink-4) — 2.56:1 against the row, below the 4.5:1 floor. */
.text-sub { font-size: 12px; color: #556070; margin-top: 2px; }

.pill { display: inline-block; padding: 3px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; }
.pill--blue { background: #eff6ff; color: #2563eb; }
.pill--purple { background: #f3e8ff; color: #7c3aed; }
.pill--teal { background: #f0fdfa; color: #0d9488; }
.pill--amber { background: #fffbeb; color: #b45309; }
.pill--rose { background: #fff1f2; color: #be123c; }
.link-mode { display: flex; gap: 16px; margin-bottom: 8px; }
.link-hint { margin: 6px 0 0; font-size: 12.5px; color: var(--ink-3); }
.pill--gray { background: var(--sunken); color: var(--ink-2); }
.pill--gap { margin-right: 4px; margin-bottom: 2px; }

.status { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
.status-dot { width: 6px; height: 6px; border-radius: 50%; }
.status--green { background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; }
.status--green .status-dot { background: #10b981; }
.status--red { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
.status--red .status-dot { background: #ef4444; }

.td-actions { text-align: right; }
/*
  The controls are visible, not revealed on hover (IVY-1206). A column headed
  ДЕЈСТВА that is empty until the pointer happens to cross the row is empty for
  anybody on a touch screen and for anybody navigating by keyboard — and it
  reads as a table with a blank column to everyone else.
*/
.actions { display: flex; justify-content: flex-end; gap: 6px; }

.action-btn {
  width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--line);
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; transition: all 0.15s; background: var(--card); color: var(--ink-2);
}

.action-btn:focus-visible { outline: 2px solid var(--brand-main); outline-offset: 2px; }
.action-btn svg { width: 16px; height: 16px; }
.action-btn--edit:hover { background: #eff6ff; color: #2563eb; }
.action-btn--danger:hover { background: #fef2f2; color: #dc2626; }

.pagination-bar { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-top: 1px solid var(--line); flex-wrap: wrap; gap: 12px; }
.pagination-info { font-size: 13px; color: var(--ink-2); }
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

/* ---- Dialog ---- */
.dialog-overlay {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(0,0,0,0.4);
  display: flex; align-items: center; justify-content: center;
  padding: 24px;
}

.dialog {
  background: var(--card); border-radius: 16px;
  width: 100%; max-width: 580px; max-height: 90vh;
  display: flex; flex-direction: column;
  box-shadow: 0 20px 60px rgba(0,0,0,0.15);
}

.dialog-header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 20px 24px; border-bottom: 1px solid var(--line);
}
.dialog-header h3 { margin: 0; font-size: 18px; font-weight: 700; color: var(--ink); }
.dialog-close {
  background: none; border: none; font-size: 24px; color: var(--ink-4);
  cursor: pointer; line-height: 1; padding: 0;
}
.dialog-close:hover { color: var(--ink-2); }

.dialog-body {
  padding: 24px; overflow-y: auto; overflow-x: hidden; flex: 1;
}
.form-input { min-width: 0; width: 100%; box-sizing: border-box; }
.form-error--pinned { margin: 0 24px 12px; }

.form-grid {
  /* minmax(0, …): a column may shrink below its content. Plain 1fr let the
     row of role checkboxes push the dialog 300px wider than the screen. */
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px;
  /* It is a fieldset, for one switch over every field. */
  min-width: 0; margin: 0; padding: 0; border: 0;
}
.form-grid:disabled { opacity: 0.6; }
.form-loading { margin: 0 0 12px; font-size: 13px; color: var(--ink-2); }

.form-group { display: flex; flex-direction: column; gap: 4px; }
.form-group--full { grid-column: 1 / -1; }
.form-group label { font-size: 13px; font-weight: 600; color: var(--ink-2); }
.req { color: #dc2626; }

.form-input {
  padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 14px; background: var(--card); outline: none;
  transition: border-color 0.2s;
}
.form-input:focus { border-color: var(--brand-main); }

.checkbox-group { display: flex; gap: 16px; margin-top: 4px; }
.checkbox-group--wrap { flex-wrap: wrap; gap: 10px 16px; }
.checkbox-group--scroll { max-height: 180px; overflow-y: auto; padding: 4px 0; }
.event-search-input { margin-bottom: 8px; }
.no-results { font-size: 13px; color: #556070; padding: 8px 0; }
.check-label {
  display: flex; align-items: center; gap: 8px;
  font-size: 14px; font-weight: 500; color: var(--ink-2); cursor: pointer;
}
.check-label input[type="checkbox"] { width: 16px; height: 16px; cursor: pointer; accent-color: var(--brand-main); }

.form-error {
  margin-top: 12px; padding: 8px 12px; background: #fef2f2;
  border: 1px solid #fecaca; border-radius: 8px;
  color: #dc2626; font-size: 13px; font-weight: 500;
}

.dialog-footer {
  display: flex; justify-content: flex-end; gap: 10px;
  padding: 16px 24px; border-top: 1px solid var(--line);
}

.btn-cancel {
  padding: 9px 20px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--card); color: var(--ink-2); font-size: 14px; font-weight: 500;
  cursor: pointer; transition: all 0.15s;
}
.btn-cancel:hover { background: var(--sunken); }

.btn-save {
  padding: 9px 24px; border: none; border-radius: 8px;
  background: var(--brand-main); color: var(--on-ivy);
  font-size: 14px; font-weight: 600; cursor: pointer;
  transition: background 0.2s;
}
.btn-save:hover:not(:disabled) { background: var(--brand-dark); }
.btn-save:disabled { opacity: 0.6; cursor: not-allowed; }

@media (max-width: 600px) {
  .form-grid { grid-template-columns: 1fr; }
  .page-header { flex-direction: column; }
}
.text-action { min-height: 44px; padding: 0 8px; border: 0; background: none; color: inherit; font: inherit; font-size: 13px; font-weight: 600; text-decoration: underline; cursor: pointer; }
</style>
