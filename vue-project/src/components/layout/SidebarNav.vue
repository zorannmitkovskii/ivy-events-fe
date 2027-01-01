<template>
  <DashSide
    :context-label="t('sidebar.eventContext')"
    :context-name="contextName"
    :plan="planLabel"
    :name="userName"
    :role="userRole"
    @close="$emit('close')"
  >
    <!-- The switcher lives inside the context card, which is what that card is
         about: it names the event, so the way to another one belongs on it. -->
    <template #context>
      <div v-if="hasMultipleEvents" class="ctx-switch">
        <button type="button" :aria-expanded="switcherOpen" @click="switcherOpen = !switcherOpen">
          {{ t('sidebar.switchEvent') }}
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke-linecap="round" />
          </svg>
        </button>

        <div v-if="switcherOpen" class="switch-menu">
          <template v-if="pinnedEvents.length">
            <p class="switch-group">{{ t('sidebar.pinnedGroup') }}</p>
            <button
              v-for="ev in pinnedEvents"
              :key="ev.id"
              type="button"
              class="switch-item"
              :class="{ current: ev.id === onboardingStore.eventId }"
              @click="switchTo(ev)"
            >{{ ev.name || t('organizerOverview.untitled') }}</button>
          </template>

          <template v-if="recentEvents.length">
            <p v-if="pinnedEvents.length" class="switch-group">{{ t('sidebar.otherGroup') }}</p>
            <button
              v-for="ev in recentEvents"
              :key="ev.id"
              type="button"
              class="switch-item"
              :class="{ current: ev.id === onboardingStore.eventId }"
              @click="switchTo(ev)"
            >{{ ev.name || t('organizerOverview.untitled') }}</button>
          </template>

          <!-- The menu shows a short head of the list; this is the way to the rest. -->
          <button type="button" class="switch-all" @click="goToMyEvents">{{ t('sidebar.allEvents') }}</button>
        </div>
      </div>
    </template>

    <template #nav>
      <!-- By when they are needed: planning, guests, the day itself, after it. -->
      <template v-for="group in navGroups" :key="group.key">
        <p v-if="group.key !== 'main'" :id="`nav-${group.key}`" class="nav-group">{{ t(`sidebar.groups.${group.key}`) }}</p>
        <div class="nav-items" :role="group.key === 'main' ? undefined : 'group'" :aria-labelledby="group.key === 'main' ? undefined : `nav-${group.key}`">
          <DashNavItem
            v-for="item in group.items"
            :key="item.key"
            :to="link(item.path)"
            :label="t(item.labelKey)"
            :icon="item.icon"
            :count="counts[item.key] || 0"
            :active="isActive(item.path)"
          />
        </div>
      </template>
    </template>

    <template #promo>
      <div v-if="showUpgrade" class="upgrade">
        <b>{{ upgradeName ? t('sidebar.upgradeTo', { plan: upgradeName }) : t('sidebar.upgradeTitle') }}</b>
        <span>{{ t(upgradeName ? 'sidebar.upgradeToBody' : 'sidebar.upgradeBody') }}</span>
        <router-link class="btn btn-gold" :to="{ name: 'dashboard.packages', params: { lang } }">
          {{ t('sidebar.upgradeCta') }}
        </router-link>
      </div>
    </template>

    <template #account>
      <SidebarAccount
        :no-links="withoutInvitation"
        @account="router.push({ name: 'account', params: { lang } })"
        @settings="goToSettings"
        @invitation-links="goToInvitationLinks"
        @packages="goToPackages"
        @support="goToSupport"
        @sign-out="signOut"
      />
    </template>
  </DashSide>
</template>

<script setup>
import { useAgencyRole } from '@/composables/useAgencyRole'
import { computed, ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DashSide from '@/components/dashboard/shell/DashSide.vue'
import DashNavItem from '@/components/dashboard/shell/DashNavItem.vue'
import SidebarAccount from '@/components/sidebar/SidebarAccount.vue'
import { DashIcons } from '@/utils/dashIcons.js'
import { getFullName, logout, hasRole } from '@/services/auth.service'
import { unsentCheckInCount } from '@/services/session'
import { onboardingStore, clearOnboarding } from '@/store/onboarding.store'
import { eventHasGallery, eventPackages, loadEventPackages } from '@/store/eventPackages.store'
import { EventCategoryEnum } from '@/enums/EventCategory.js'
import { packageName, PARTY_CATEGORIES } from '@/utils/packagePrice'
import { eventsService } from '@/services/events.service'
import { packageService } from '@/services/package.service'
import { guestsService } from '@/services/guests.service'
import { quotesService } from '@/services/quotes.service'
import { agencyInviteService } from '@/services/agencyInvite.service'
import { selectEvent } from '@/services/eventSelection.service'
import { plannedWithoutInvitation } from '@/utils/withoutInvitation'
import { eventsQuery } from '@/utils/agencyEventsQuery'
import { leadOrganizerService } from '@/services/leadOrganizer.service'
import { showWorkspace, workspaceHeader } from '@/store/workspaceHeader.store'
import useWorkspaceEvents from '@/composables/useWorkspaceEvents'
import { eventDay } from '@/utils/localeDate'

/** The switcher shows a short head of the list; the rest is one click away. */
const MAX_UNPINNED_IN_SWITCHER = 6

defineEmits(['close', 'navigate'])

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const lang = computed(() => route.params.lang || 'mk')

const link = (section) => `/${lang.value}/dashboard/events/${section}`

const isActive = (section) => String(route.path || '').includes(`/dashboard/events/${section}`)

const isGallery = computed(() => onboardingStore.selectedCategory === EventCategoryEnum.GALLERY)

// The selected event's own packages, not the user's: each event is paid for apart.
const hasPackage = (type) => !!eventPackages.packages?.includes(type)
const hasInvPremium = computed(() => hasPackage('INV_PREMIUM'))
// Agency staff work for an agency, whose plan is the agency's — the couple's
// Premium upsell on every event screen was an offer they cannot act on.
const { seesAmounts } = useAgencyRole()
const isAgencyStaff = computed(() => hasRole('AGENCY') || hasRole('AGENCY_MEMBER'))
// Offered once it is known that the event does not have it.
const sold = ref([])
const premiumSold = computed(() => sold.value.some((pkg) => pkg.packageType === 'INV_PREMIUM')
  && !eventPackages.notSold?.includes('INV_PREMIUM'))
/** Outside weddings the packages have names of their own. */
const ownName = (type) => {
  const pkg = sold.value.find((each) => each.packageType === type)
  return pkg && PARTY_CATEGORIES.includes(pkg.packageCategory) ? packageName(pkg, lang.value) : ''
}
const upgradeName = computed(() => ownName('INV_PREMIUM'))
async function loadPremiumSold(category, current) {
  try {
    const list = await packageService.listByCategory(category)
    if (current()) sold.value = list
  } catch {
    // Not known: nothing is offered.
  }
}
const showUpgrade = computed(() => premiumSold.value && !!eventPackages.packages && !hasInvPremium.value && !isAgencyStaff.value)

/** The plan on the context card — the highest one bought, or nothing. */
const planLabel = computed(() => {
  if (hasInvPremium.value) return ownName('INV_PREMIUM') || 'Premium'
  if (hasPackage('INV_PRO')) return ownName('INV_PRO') || 'Pro'
  return ''
})

const allNavItems = [
  { key: 'overview', group: 'main', path: 'overview', labelKey: 'sidebar.overview', icon: DashIcons.overview },
  { key: 'tasks', group: 'plan', path: 'tasks', labelKey: 'sidebar.tasks', icon: DashIcons.tasks },
  { key: 'calendar', group: 'plan', path: 'calendar', labelKey: 'sidebar.calendar', icon: DashIcons.calendar },
  { key: 'budget', group: 'plan', path: 'budget', labelKey: 'sidebar.budget', icon: DashIcons.budget },
  { key: 'finance', group: 'plan', path: 'finance', labelKey: 'sidebar.finance', icon: DashIcons.budget },
  { key: 'moodboard', group: 'plan', path: 'moodboard', labelKey: 'sidebar.moodboard', icon: DashIcons.gallery },
  { key: 'quotes', group: 'plan', path: 'quotes', labelKey: 'sidebar.vendors', icon: DashIcons.vendors },
  { key: 'catering', group: 'plan', path: 'catering', labelKey: 'sidebar.catering', icon: DashIcons.catering },
  { key: 'team', group: 'plan', path: 'team', labelKey: 'sidebar.partner', icon: DashIcons.team },
  // Per-event, unlike the pipeline and the agency settings: an approval belongs
  // to one wedding, so it belongs in the sidebar that is already scoped to one.
  { key: 'approvals', group: 'plan', path: 'approvals', labelKey: 'sidebar.approvals', icon: DashIcons.tasks },
  { key: 'documents', group: 'plan', path: 'documents', labelKey: 'sidebar.documents', icon: DashIcons.documents },
  { key: 'guests', group: 'guests', path: 'guests', labelKey: 'sidebar.guests', icon: DashIcons.guests },
  { key: 'links', group: 'guests', path: 'invitation-links', labelKey: 'sidebar.shareInvitation', icon: DashIcons.link },
  { key: 'tables', group: 'guests', path: 'tables', labelKey: 'sidebar.seating', icon: DashIcons.seating },
  { key: 'announcements', group: 'guests', path: 'announcements', labelKey: 'sidebar.announcements', icon: DashIcons.messages },
  { key: 'agenda', group: 'day', path: 'agenda', labelKey: 'sidebar.agenda', icon: DashIcons.agenda },
  { key: 'check-in', group: 'day', path: 'check-in', labelKey: 'sidebar.checkIn', icon: DashIcons.checkIn },
  { key: 'gallery', group: 'after', path: 'gallery', labelKey: 'sidebar.gallery', icon: DashIcons.gallery },
  { key: 'contributions', group: 'after', path: 'contributions', labelKey: 'sidebar.contributions', icon: DashIcons.gallery },
  { key: 'post-event', group: 'after', path: 'post-event', labelKey: 'sidebar.postEvent', icon: DashIcons.postEvent },
]

const GALLERY_NAV_KEYS = ['gallery', 'links']
const GROUPS = ['main', 'plan', 'guests', 'day', 'after']

const navGroups = computed(() => {
  const shown = allNavItems.filter((it) => {
    if (isGallery.value) return GALLERY_NAV_KEYS.includes(it.key)
    if (it.key === 'gallery') return eventHasGallery()
    // Nothing to share until there is an invitation (AG-08).
    if (it.key === 'links') return !withoutInvitation.value
    // Approvals pass between a couple and its agency; without one there are none.
    // The agency's own papers; a client sees what is shared in their space (AG-80).
    // What the client pays the agency and what it keeps: for who may see its amounts (AG-96).
    if (it.key === 'finance') return isAgencyStaff.value && seesAmounts.value
    if (it.key === 'documents') return isAgencyStaff.value
    if (it.key === 'approvals') return isAgencyStaff.value || hasAgency.value
    return true
  })
  if (isGallery.value) return [{ key: 'main', items: shown }]
  return GROUPS.map((key) => ({ key, items: shown.filter((it) => it.group === key) })).filter((group) => group.items.length)
})

const userName = computed(() => getFullName() || t('sidebar.defaultUser'))
// The same words the agency shell uses, so one person is not an "organizer"
// inside an event and an "agency administrator" one click away.
const userRole = computed(() => {
  if (hasRole('AGENCY')) return t('agencySidebar.ownerRole')
  if (hasRole('AGENCY_MEMBER')) return t('agencySidebar.memberRole')
  return t('sidebar.eventPlanner')
})

/*
  The gold counter the design puts on a row.

  Only one number is worth carrying: how many invited guests have not answered.
  It is the thing the row is for — the design's own example is "Гости и
  одговори · 9" — and it is the only count on this sidebar that means something
  is waiting on the person rather than simply existing.
*/
const counts = ref({})
const hasAgency = ref(false)
const withoutInvitation = ref(false)

const eventName = ref('')
const eventDate = ref('')

/** The line the design puts on the context card: the event and its date. */
const contextName = computed(() => {
  if (!eventName.value) return ''
  return eventDate.value ? `${eventName.value} · ${eventDate.value}` : eventName.value
})

const { rows, pinnedEvents, load: loadWorkspace } = useWorkspaceEvents()
const switcherOpen = ref(false)
const hasMultipleEvents = computed(() => rows.value.length > 1)
const recentEvents = computed(() =>
  rows.value
    .filter((r) => !r.pinned)
    .slice(0, MAX_UNPINNED_IN_SWITCHER)
    .map((r) => r.event),
)

onMounted(loadWorkspace)

// The menu stays on screen when another event is selected, so it reads each one.
watch(() => onboardingStore.eventId, loadEvent, { immediate: true })

async function loadEvent(id) {
  eventName.value = ''
  eventDate.value = ''
  counts.value = {}
  hasAgency.value = false
  withoutInvitation.value = false
  sold.value = []
  showWorkspace()
  loadEventPackages(id)
  if (!id || id === 'demo') return
  /** An answer about an event that is no longer the selected one is dropped. */
  const current = () => onboardingStore.eventId === id

  try {
    const ev = await eventsService.getById(id)
    if (!current()) return
    withoutInvitation.value = plannedWithoutInvitation(ev)
    // An event without a category is a wedding, as on the server.
    loadPremiumSold(ev.categoryType || 'WEDDING', current)
    eventName.value = ev.name || ev.title || ''
    workspaceHeader.event = eventName.value
    if (ev.date || ev.eventDate) {
      const d = eventDay(ev.date || ev.eventDate)
      eventDate.value = d.toLocaleDateString(locale.value, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    }
  } catch {
    // The sidebar renders without the context card rather than not at all.
  }

  quotesService.compare().then((offers) => { if (current()) counts.value = { ...counts.value, quotes: (offers?.data ?? []).length } }, () => {})

  if (isAgencyStaff.value) {
    leadOrganizerService.workspace(id).then((found) => {
      if (current() && found?.agencyName) Object.assign(workspaceHeader, { agency: found.agencyName, lead: found.leadName || '' })
    }, () => {})
  } else {
    agencyInviteService.eventAgency(id).then((agency) => { if (current()) hasAgency.value = !!agency }, () => {})
  }

  try {
    // The counts endpoint, not the guest list: the sidebar needs one number,
    // and pulling three hundred rows to compute it is three hundred rows.
    const status = await guestsService.getStatusCounts(id)
    if (current()) counts.value = { ...counts.value, guests: status?.awaitingReply || 0 }
  } catch {
    // A counter is an extra, never a reason for the navigation to fail.
  }
}

/**
 * Switching stays on the current section — someone looking at the guest list of
 * one event wants the guest list of the other, not to be sent back to an
 * overview. The layout is keyed by the event, so the page under us reloads.
 */
function switchTo(event) {
  switcherOpen.value = false
  selectEvent(event)
}

// An agency's events live in the agency shell; the personal /organizer
// overview showed them a second, different list with no way back.
function goToMyEvents() {
  switcherOpen.value = false
  if (isAgencyStaff.value) {
    router.push({ path: `/${lang.value}/agency/events`, query: eventsQuery() })
    return
  }
  router.push({ name: 'dashboard.organizer', params: { lang: lang.value } })
}
function goToSettings() {
  router.push(`/${lang.value}/dashboard/events/settings`)
}
function goToInvitationLinks() {
  router.push(`/${lang.value}/dashboard/events/invitation-links`)
}
function goToPackages() {
  router.push({ name: 'dashboard.packages', params: { lang: lang.value } })
}
function goToSupport() {
  router.push(`/${lang.value}/dashboard/events/support`)
}
async function signOut() {
  // Arrivals recorded at the door and not sent yet are not thrown away
  // without a word (IVA-14.2): the person is told what happens to them.
  const unsent = await unsentCheckInCount()
  if (unsent > 0 && !window.confirm(t('checkin.unsentOnSignOut', { n: unsent }))) return
  logout()
  clearOnboarding()
  router.push(`/${lang.value}/auth/login`)
}
</script>

<style scoped>
/* The sidebar's own shell is `DashSide`; everything here is the event switcher,
   which the mockup does not draw because it only ever has one event. */
.ctx-switch {
  position: relative;
  margin-top: 10px;
}

.ctx-switch > button {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  font-size: 13px;
  color: #8fa398;
}

.ctx-switch > button:hover {
  color: #fff;
}

.ctx-switch svg {
  width: 14px;
  height: 14px;
}

.switch-menu {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  left: -6px;
  right: -6px;
  max-height: 320px;
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  box-shadow: var(--shadow);
}

.nav-group {
  margin: 14px 0 4px;
  padding: 0 12px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #8fa398;
}

.nav-items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.switch-group {
  padding: 8px 10px 4px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-3);
}

.switch-item,
.switch-all {
  display: block;
  width: 100%;
  padding: 9px 10px;
  border-radius: 8px;
  text-align: left;
  font-size: 14px;
  color: var(--ink);
}

.switch-item:hover,
.switch-all:hover {
  background: var(--mist-2);
}

.switch-item.current {
  font-weight: 600;
  color: var(--ivy);
}

.switch-all {
  margin-top: 4px;
  border-top: 1px solid var(--line);
  border-radius: 0 0 8px 8px;
  color: var(--ink-2);
}
</style>
