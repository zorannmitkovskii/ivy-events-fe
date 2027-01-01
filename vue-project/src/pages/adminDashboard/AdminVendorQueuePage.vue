<template>
  <div class="queue">
    <header class="head">
      <h1>{{ t('vendorQueue.title') }}</h1>
      <p class="sub">{{ t('vendorQueue.subtitle') }}</p>
      <!-- What is not a decision waits under the list, one click away (AD-11). -->
      <p class="head-links">
        <button class="link-btn" type="button" data-testid="to-new-vendor" @click="openForm(newForm.$el)">{{ t('vendorOpen.title') }}</button>
        <button class="link-btn" type="button" data-testid="to-owner" @click="openForm(ownerBox)">{{ t('vendorOwner.submit') }}</button>
        <router-link class="link-btn" :to="{ name: 'admin.vendorPlans' }" data-testid="vendor-plans-link">{{ t('vendorPlan.admin.title') }} →</router-link>
      </p>
    </header>

    <AgencyClosings words="vendor" @changed="load" />
    <nav class="status-tabs" :aria-label="t('vendorQueue.title')">
      <button
        v-for="tab in STATUSES"
        :key="tab"
        type="button"
        :aria-pressed="status === tab"
        @click="show(tab)"
      >{{ t(`vendorQueue.tabs.${tab}`) }}{{ tab === 'CHANGES' && waitingChanges ? ` (${waitingChanges})` : '' }}</button>
    </nav>

    <VendorChangesQueue v-if="status === 'CHANGES'" @count="waitingChanges = $event" />
    <ReportedReviews v-else-if="status === 'REVIEWS'" />
    <p v-else-if="loading" class="state">{{ t('directory.loading') }}</p>
    <p v-else-if="!items.length" ref="empty" class="state">{{ t(status === 'SUBMITTED' ? 'vendorQueue.empty' : 'vendorQueue.emptyStatus') }}</p>

    <ul v-else ref="list" class="applications">
      <li v-for="vendor in items" :key="vendor.id">
        <div class="summary">
          <h2>{{ vendor.name }}</h2>
          <p class="meta">
            {{ t(`vendorType.${vendor.type}`) }}
            <template v-if="vendor.city"> · {{ vendor.city }}</template>
            · {{ t('vendorApp.complete', { n: vendor.completeness }) }}
          </p>
          <p class="meta">
            {{ t('vendorQueue.contact') }}: {{ [vendor.contactPhone, vendor.contactEmail].filter(Boolean).join(' · ') || '—' }}
          </p>
          <p v-if="!vendor.hasOwner" class="meta warn">{{ t('vendorQueue.noOwner') }}</p>
          <p v-else-if="vendor.emailVerified != null" :class="['meta', { warn: !vendor.emailVerified }]">
            {{ t(vendor.emailVerified ? 'vendorQueue.emailVerified' : 'vendorQueue.emailNotVerified') }}
          </p>
          <p v-if="vendor.reviewNote" class="meta">{{ t('vendorQueue.reason') }}: {{ vendor.reviewNote }}</p>
          <p v-if="vendor.description" class="description">{{ vendor.description }}</p>

          <!-- The whole profile, so a decision is made on what was actually
               filled in rather than on a name and a category. -->
          <dl class="fields">
            <div v-for="field in filledFields(vendor)" :key="field.key">
              <dt>{{ t(field.labelKey) }}</dt>
              <dd>{{ vendor.values[field.key] }}</dd>
            </div>
          </dl>

          <h3>{{ t('vendorQueue.photos') }}</h3>
          <p v-if="!photosOf(vendor).length" class="meta">{{ t('vendorQueue.noPhotos') }}</p>
          <ul v-else class="photos">
            <li v-for="photo in photosOf(vendor)" :key="photo.id">
              <a :href="photo.url" target="_blank" rel="noopener">
                <img :src="photo.thumbnailUrl || photo.url" :alt="photo.title || vendor.name" loading="lazy" />
              </a>
            </li>
          </ul>
        </div>

        <div class="decision">
          <template v-if="DECISIONS[status]">
            <button v-if="DECISIONS[status].approve" class="btn" type="button" :disabled="busy" @click="decide(vendor, 'APPROVED')">
              {{ t(DECISIONS[status].approve) }}
            </button>

            <template v-if="DECISIONS[status].refuse.length">
              <label class="field">
                <span>{{ t('vendorQueue.reason') }}</span>
                <textarea v-model.trim="notes[vendor.id]" rows="3" maxlength="500"></textarea>
              </label>
              <fieldset v-if="status === 'SUBMITTED'" class="to-fix">
                <legend>{{ t('vendorDecisions.markToFix') }}</legend>
                <label v-for="part in FIXABLE" :key="part">
                  <input type="checkbox" :value="part" :checked="(fixes[vendor.id] ?? []).includes(part)" @change="mark(vendor.id, part)" />
                  {{ t(`vendorDecisions.part.${part}`) }}
                </label>
              </fieldset>
              <button
                v-for="choice in DECISIONS[status].refuse"
                :key="choice.decision"
                :class="['link-btn', { danger: choice.danger }]"
                type="button"
                :disabled="busy"
                @click="decide(vendor, choice.decision)"
              >{{ t(choice.label) }}</button>
              <p v-if="noteMissing === vendor.id" class="error" role="alert">{{ t('vendorQueue.noteRequired') }}</p>
            </template>
          </template>
          <VendorDecisionLog :vendor-id="String(vendor.id)" />
          <button v-if="!vendor.hasOwner" class="link-btn" type="button" data-testid="set-owner" @click="setOwner(vendor)">
            {{ t('vendorOwner.submit') }}
          </button>
        </div>
      </li>
    </ul>

    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <!-- A vendor gets its account here and nowhere else: the portal needs the
         VENDOR role, and no other screen hands it out. -->
    <VendorOpenForm ref="newForm" @opened="show('DRAFT')" />
    <details ref="ownerBox" class="owner-box" data-testid="owner-box">
      <summary>{{ t('vendorOwner.submit') }}</summary>
      <VendorOwnerForm :preselect="ownerFor" />
    </details>
  </div>
</template>

<script setup>
import { getErrorMessage } from '@/services/apiError'
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useListMemory } from '@/composables/useListMemory'
import { focusNext } from '@/utils/focusNext'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import AgencyClosings from '@/components/admin/AgencyClosings.vue'
import ReportedReviews from '@/components/admin/ReportedReviews.vue'
import VendorChangesQueue from '@/components/admin/VendorChangesQueue.vue'
import VendorDecisionLog from '@/components/admin/VendorDecisionLog.vue'
import VendorOwnerForm from '@/components/admin/VendorOwnerForm.vue'
import VendorOpenForm from '@/components/admin/VendorOpenForm.vue'

const { t } = useI18n()

const STATUSES = ['SUBMITTED', 'CHANGES', 'CHANGES_REQUESTED', 'DRAFT', 'APPROVED', 'SUSPENDED', 'REJECTED', 'REVIEWS']

/** What can be decided from each status. The rest wait for the vendor. */
const DECISIONS = {
  SUBMITTED: {
    approve: 'vendorQueue.approve',
    refuse: [
      { decision: 'CHANGES_REQUESTED', label: 'vendorQueue.requestChanges' },
      { decision: 'REJECTED', label: 'vendorQueue.reject', danger: true },
    ],
  },
  APPROVED: { refuse: [{ decision: 'SUSPENDED', label: 'vendorQueue.suspend', danger: true }] },
  SUSPENDED: { approve: 'vendorQueue.restore', refuse: [] },
}

/** In the address and for the session, so Back and the menu return to the same tab (AUI-04). */
const { start, keep } = useListMemory(['status'])
const status = ref(STATUSES.includes(start.status) ? start.status : 'SUBMITTED')
const list = ref(null)
const busy = ref(false)
/** The vendor whose refusal is waiting for a reason. */
const noteMissing = ref('')
const empty = ref(null)
const items = ref([])
const notes = reactive({})
/** What the owner should put right, per vendor. */
const fixes = reactive({})
const FIXABLE = ['name', 'type', 'description', 'city', 'contact', 'trade', 'services', 'photos']
const loading = ref(true)
const error = ref('')
const ownerFor = ref('')
const newForm = ref(null)
const ownerBox = ref(null)

/** How many public profiles have changes to read: the bell leads here for them too (VD-10). */
const waitingChanges = ref(0)

onMounted(async () => {
  await load()
  if (status.value === 'CHANGES') return
  const waiting = await vendorApplicationService.drafts().catch(() => null)
  waitingChanges.value = (waiting?.data?.data ?? waiting?.data ?? []).length ?? 0
})

/** Opens the owner form on this vendor. */
function setOwner(vendor) {
  ownerFor.value = vendor.id
  openForm(ownerBox.value)
}

/** Opens a folded form and goes to it, for the eyes and for the keyboard. */
function openForm(box) {
  box.open = true
  box.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  box.querySelector('summary')?.focus({ preventScroll: true })
}

function show(next) {
  status.value = next
  items.value = []
  noteMissing.value = ''
  error.value = ''
  keep({ status: next === 'SUBMITTED' ? '' : next })
  return load()
}

async function load() {
  const asked = status.value
  // The changes tab reads its own list.
  if (asked === 'CHANGES') return
  loading.value = true
  try {
    const response = await vendorApplicationService.queue(asked)
    // A slower answer for a tab already left must not fill this one.
    if (asked === status.value) items.value = response?.data ?? response ?? []
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

function mark(id, part) {
  const now = fixes[id] ?? []
  fixes[id] = now.includes(part) ? now.filter((one) => one !== part) : [...now, part]
}

async function decide(vendor, decision) {
  error.value = ''
  noteMissing.value = ''
  if (decision !== 'APPROVED' && !notes[vendor.id]) {
    noteMissing.value = vendor.id
    return
  }
  const at = items.value.indexOf(vendor)
  busy.value = true
  try {
    await vendorApplicationService.decide(vendor.id, decision, notes[vendor.id],
      decision === 'CHANGES_REQUESTED' ? fixes[vendor.id] ?? [] : undefined)
    delete notes[vendor.id]
    delete fixes[vendor.id]
    await load()
    await focusNext(() => list.value?.querySelectorAll('.summary > h2'), at, () => empty.value)
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

const SHOWN_ELSEWHERE = ['name', 'description', 'city']

function photosOf(vendor) {
  return (vendor.media ?? []).filter(item => item.kind === 'IMAGE')
}

function filledFields(vendor) {
  return vendor.fields.filter(field =>
    !SHOWN_ELSEWHERE.includes(field.key) && vendor.values[field.key])
}
</script>

<style scoped>
.queue { display: flex; flex-direction: column; gap: 16px; padding: 4px; }
.head h1 { margin: 0; font-size: 22px; }
.sub { margin: 4px 0 0; font-size: 13px; color: var(--ink-2); }

.head-links { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 4px 0 0; }
.head-links .link-btn { min-height: 40px; display: inline-flex; align-items: center; text-decoration: underline; text-underline-offset: 3px; }
.owner-box summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 600; }

.applications { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.applications > li {
  display: flex; gap: 20px; flex-wrap: wrap;
  padding: 16px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line);
}

.summary { flex: 1 1 380px; }
.summary h2 { margin: 0; font-size: 17px; }
.meta { margin: 4px 0 0; font-size: 12.5px; color: var(--ink-3); }
.description { margin: 10px 0 0; font-size: 14px; }

.fields { margin: 12px 0 0; display: grid; gap: 8px 20px;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
.fields dt { font-size: 11.5px; color: var(--ink-3); }
.fields dd { margin: 2px 0 0; font-size: 13.5px; }

.decision { display: flex; flex-direction: column; gap: 10px; min-width: 220px; }
.field { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; }
.status-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.status-tabs button { min-height: 40px; padding: 0 14px; border: 1px solid var(--line-2); border-radius: 999px;
  background: var(--surface); font-size: 13.5px; cursor: pointer; }
.status-tabs button[aria-pressed='true'] { border-color: var(--brand); background: var(--brand); color: var(--on-ivy); }
.meta.warn { color: var(--warning); }
.summary h3 { margin: 14px 0 0; font-size: 13.5px; }
.photos { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 0; padding: 0; list-style: none; }
.photos img { display: block; width: 96px; height: 96px; border-radius: 8px; object-fit: cover; }
.field textarea { padding: 7px 10px; border: 1px solid var(--line-2); border-radius: 8px; font-size: 13px; }

.btn { padding: 9px 16px; border: 0; border-radius: 8px; background: var(--brand);
  color: var(--on-ivy); font-size: 14px; cursor: pointer; }
.link-btn { border: 0; background: none; color: var(--brand); cursor: pointer;
  font-size: 13px; padding: 0; text-align: left; }
.link-btn.danger { color: var(--error); }

.state { color: var(--ink-2); }
.error { font-size: 13px; color: var(--error); }
.to-fix { margin: 8px 0; padding: 0; border: 0; }
.to-fix legend { font-size: 14px; font-weight: 600; }
.to-fix label { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; margin-right: 14px; font-size: 14px; }
</style>
