<template>
  <div class="vendor-home">
    <PageHead :title="t('vendorWork.home.title')" :subtitle="t('vendorWork.home.subtitle')">
      <!-- One main step, chosen from what is waiting (VS-11); the lists below lead to the rest. -->
      <template v-if="next" #actions>
        <RouterLink class="btn btn-primary btn-sm" data-testid="home-next" :to="next.to">{{ next.label }}</RouterLink>
      </template>
    </PageHead>

    <div v-if="error" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>
    </div>
    <p v-else-if="!home" class="muted">{{ t('common.loading') }}</p>

    <template v-else>
      <div class="kpis">
        <RouterLink v-if="home.kpis.newInquiries != null" class="kpi" :to="{ name: 'vendor.inbox', query: { workflow: 'NEW' } }">
          <span>{{ t('vendorWork.kpi.newInquiries') }}</span>
          <strong>{{ home.kpis.newInquiries }}</strong>
          <small>{{ t('vendorWork.kpi.newInquiriesNote') }}</small>
        </RouterLink>
        <RouterLink v-if="home.kpis.awaitingReply != null" :class="['kpi', { danger: home.kpis.awaitingReply > 0 }]" :to="{ name: 'vendor.inbox', query: { workflow: 'AWAITING' } }">
          <span>{{ t('vendorWork.kpi.awaitingReply') }}</span>
          <strong>{{ home.kpis.awaitingReply }}</strong>
          <small>{{ t('vendorWork.kpi.awaitingReplyNote') }}</small>
        </RouterLink>
        <a v-if="home.kpis.dueContacts != null" :class="['kpi', { danger: home.kpis.dueContacts > 0 }]" href="#contacts" data-testid="kpi-contacts">
          <span>{{ t('vendorWork.kpi.contacts') }}</span>
          <strong>{{ home.kpis.dueContacts }}</strong>
          <small>{{ t('vendorWork.kpi.contactsNote') }}</small>
        </a>
        <a v-if="home.kpis.upcomingEngagements != null" class="kpi" href="#upcoming">
          <span>{{ t('vendorWork.kpi.upcoming') }}</span>
          <strong>{{ home.kpis.upcomingEngagements }}</strong>
          <small>{{ t('vendorWork.kpi.upcomingNote') }}</small>
        </a>
        <a v-if="home.kpis.expiringQuotes != null" class="kpi" href="#expiring" data-testid="kpi-expiring">
          <span>{{ t('vendorWork.kpi.expiring') }}</span>
          <strong>{{ home.kpis.expiringQuotes }}</strong>
          <small>{{ t('vendorWork.kpi.expiringNote') }}</small>
        </a>
        <a v-if="home.kpis.heldDates != null" class="kpi" href="#held" data-testid="kpi-held">
          <span>{{ t('vendorWork.kpi.held') }}</span>
          <strong>{{ home.kpis.heldDates }}</strong>
          <small>{{ t('vendorWork.kpi.heldNote') }}</small>
        </a>
        <RouterLink v-if="opens('vendor.microsite')" class="kpi" :to="{ name: 'vendor.microsite' }">
          <span>{{ t('vendorWork.kpi.microsite') }}</span>
          <strong>{{ home.kpis.micrositePublished ? t('vendorWork.microsite.live') : t('vendorWork.microsite.draft') }}</strong>
          <small>{{ home.kpis.micrositePublished ? t('vendorWork.kpi.micrositeLiveNote') : t('vendorWork.kpi.micrositeDraftNote') }}</small>
        </RouterLink>
      </div>

      <DayPriorities />

      <div class="section-line">
        <div>
          <h2>{{ t('vendorWork.home.attention') }}</h2>
          <p>{{ t('vendorWork.home.attentionHint') }}</p>
        </div>
      </div>

      <div class="two-col">
        <section class="card" aria-labelledby="vendor-activities">
          <h3 id="vendor-activities">{{ t('vendorWork.home.activities') }}</h3>
          <p class="lede">{{ t('vendorWork.home.activitiesHint') }}</p>
          <ul v-if="activities.length" class="lines">
            <li v-for="(activity, index) in activities" :key="`${activity.kind}-${index}`" class="line">
              <RouterLink class="activity" :to="linkFor(activity)">
                <b>{{ activityTitle(activity) }}</b>
                <small>{{ activitySubline(activity) }}</small>
              </RouterLink>
              <span :class="['pill', TONE[activity.kind]]">{{ t(`vendorWork.activity.tag.${activity.kind}`) }}</span>
            </li>
          </ul>
          <p v-else class="empty">{{ t('vendorWork.home.noActivities') }}</p>
        </section>

        <section class="card" aria-labelledby="vendor-readiness">
          <h3 id="vendor-readiness">{{ t('vendorWork.readiness.title') }}</h3>
          <p class="lede">{{ t('vendorWork.readiness.hint') }}</p>
          <ReadinessMeter :readiness="home.readiness" :approval-status="home.vendor.approvalStatus" />
          <RouterLink v-if="home.readiness.percent < 100 && opens('vendor.profile')" class="text-link" :to="{ name: 'vendor.profile' }">{{ t('vendorWork.readiness.continue') }} →</RouterLink>
        </section>
      </div>

      <section v-if="home.kpis.dueContacts != null" id="contacts" class="card contacts" aria-labelledby="contacts-title">
        <h3 id="contacts-title">{{ t('vendorWork.home.contacts') }}</h3>
        <ul v-if="home.dueContacts?.length" class="lines" data-testid="contacts-list">
          <li v-for="contact in home.dueContacts" :key="contact.inquiryId" class="line">
            <RouterLink class="activity" :to="{ name: 'vendor.inbox', query: { inquiry: contact.inquiryId } }">
              <b>{{ contact.clientName || t('inbox.someone') }}</b>
              <small>{{ [formatDay(contact.on, locale), contact.ownerName].filter(Boolean).join(' · ') }}</small>
            </RouterLink>
            <span :class="['pill', contact.late ? 'red' : 'amber']">{{ t(contact.late ? 'vendorWork.home.late' : 'vendorWork.home.today') }}</span>
          </li>
        </ul>
        <p v-else class="empty">{{ t('vendorWork.home.noContacts') }}</p>
      </section>

      <p v-if="home.nextConfirmed" class="card next-job" data-testid="next-confirmed">
        {{ t('vendorWork.home.nextJob') }}: <b>{{ momentText(home.nextConfirmed.startsAt, locale) }}</b> · {{ nameOf(home.nextConfirmed) }}
      </p>

      <div v-if="home.kpis.expiringQuotes != null || home.kpis.heldDates != null" class="two-col answers">
        <section v-if="home.kpis.expiringQuotes != null" id="expiring" class="card" aria-labelledby="expiring-title">
          <h3 id="expiring-title">{{ t('vendorWork.home.expiring') }}</h3>
          <ul v-if="home.expiringQuotes?.length" class="lines" data-testid="expiring-list">
            <li v-for="quote in home.expiringQuotes" :key="quote.quoteId" class="line">
              <RouterLink class="activity" :to="{ name: 'vendor.inbox', query: { inquiry: quote.inquiryId } }">
                <b>{{ quote.title || t('deals.quoteTitle') }} · {{ formatMoney(quote.total, quote.currency, locale) }}</b>
                <small>{{ quote.clientName || t('inbox.someone') }} · {{ t('quotes.expires', { when: momentText(quote.expiresAt, locale) }) }}</small>
              </RouterLink>
            </li>
          </ul>
          <p v-else class="empty">{{ t('vendorWork.home.noExpiring') }}</p>
        </section>
        <section v-if="home.kpis.heldDates != null" id="held" class="card" aria-labelledby="held-title">
          <h3 id="held-title">{{ t('vendorWork.home.held') }}</h3>
          <ul v-if="home.heldDates?.length" class="lines" data-testid="held-list">
            <li v-for="booking in home.heldDates" :key="booking.bookingId" class="line">
              <div>
                <b>{{ momentText(booking.startsAt, locale) }} · {{ nameOf(booking) }}</b>
                <small>{{ booking.holdUntil ? t('deals.heldUntil', { when: momentText(booking.holdUntil, locale) }) : t('vendorWork.home.noDeadline') }}</small>
              </div>
            </li>
          </ul>
          <p v-else class="empty">{{ t('vendorWork.home.noHeld') }}</p>
        </section>
      </div>

      <div v-if="home.kpis.upcomingEngagements != null" id="upcoming" class="section-line">
        <div>
          <h2>{{ t('vendorWork.home.upcoming') }}</h2>
          <p>{{ t('vendorWork.home.upcomingHint') }}</p>
        </div>
        <RouterLink :to="{ name: 'vendor.calendar' }">{{ t('vendorWork.home.seeCalendar') }} →</RouterLink>
      </div>

      <section v-if="home.kpis.upcomingEngagements != null" class="card">
        <ul v-if="home.upcoming.length" class="lines">
          <li v-for="booking in shownUpcoming" :key="booking.bookingId" class="line">
            <div>
              <b>{{ formatDay(booking.startsAt, locale) }} · {{ booking.title || booking.eventName || t('vendorPortal.untitled') }}</b>
              <small v-if="booking.eventName && booking.title">{{ booking.eventName }}</small>
            </div>
            <span :class="['pill', booking.status === 'CONFIRMED' ? 'green' : 'amber']">
              {{ t(`vendorWork.booking.${booking.status}`) }}
            </span>
          </li>
        </ul>
        <p v-else class="empty">{{ t('vendorWork.home.noUpcoming') }}</p>
        <button v-if="home.upcoming.length > shownUpcoming.length" type="button" class="btn btn-ghost btn-sm" @click="allUpcoming = true">{{ t('vendorWork.home.showAll', { n: home.upcoming.length }) }}</button>
      </section>
    </template>
  </div>
</template>

<script setup>
/**
 * The vendor studio's home (2026 vendor design, "Контролна табла").
 *
 * <p>The inquiries that lead to a booking come first — new, then in
 * conversation — then the dates already held, then whatever is keeping the
 * profile or the microsite from bringing in more. One request fills it.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import DayPriorities from '@/components/vendor/insight/DayPriorities.vue'
import ReadinessMeter from '@/components/vendor/ReadinessMeter.vue'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { momentText } from '@/composables/useAdminNames'
import { formatDay, formatMoney } from '@/utils/agencyFormat.js'
import { usePrivileges } from '@/composables/usePrivileges'
import { privilegeForRoute } from '@/router/vendorTabs'

const TONE = {
  INQUIRY_NEW: 'red',
  INQUIRY_IN_CONVERSATION: 'amber',
  BOOKING_HELD: 'amber',
  PROFILE_INCOMPLETE: 'slate',
  MICROSITE_DRAFT: 'slate',
  PORTFOLIO_EMPTY: 'slate',
}

/** Where each activity is dealt with. */
const DESTINATION = {
  INQUIRY_NEW: 'vendor.inbox',
  INQUIRY_IN_CONVERSATION: 'vendor.inbox',
  BOOKING_HELD: 'vendor.calendar',
  PROFILE_INCOMPLETE: 'vendor.profile',
  MICROSITE_DRAFT: 'vendor.microsite',
  PORTFOLIO_EMPTY: 'vendor.portfolio',
}

const { t, locale } = useI18n()

const home = ref(null)
const FIRST_UPCOMING = 5
const allUpcoming = ref(false)
const shownUpcoming = computed(() => (allUpcoming.value ? home.value.upcoming : home.value.upcoming.slice(0, FIRST_UPCOMING)))
const nameOf = (booking) => booking.title || booking.eventName || t('vendorPortal.untitled')
const error = ref('')

onMounted(load)

async function load() {
  error.value = ''
  try {
    home.value = unwrap(await vendorWorkspaceService.home())
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

const { can } = usePrivileges()
/** A member is not sent to a screen they were not given. */
const opens = (name) => can(privilegeForRoute(name))

const activities = computed(() => (home.value?.activities ?? []).filter((activity) => opens(linkFor(activity).name)))

/**
 * The one step to take now: somebody waiting for an answer, then the next
 * date, then whatever the public presence still needs. The server has already
 * put the most urgent first.
 */
const next = computed(() => {
  if (!home.value) return null
  const waiting = activities.value.find((activity) => activity.inquiryId || activity.bookingId)
  const first = activities.value[0]
  if (waiting) return { to: linkFor(waiting), label: t(`vendorWork.home.next.${waiting.kind}`) }
  if (home.value.kpis.upcomingEngagements > 0 && opens('vendor.calendar')) {
    return { to: { name: 'vendor.calendar' }, label: t('vendorWork.home.next.UPCOMING') }
  }
  return first ? { to: linkFor(first), label: activityTitle(first) } : null
})

const localeCode = computed(() => locale.value)

function linkFor(activity) {
  const name = DESTINATION[activity.kind] || 'vendor.home'
  return activity.inquiryId ? { name, query: { inquiry: activity.inquiryId } } : { name }
}

function activityTitle(activity) {
  return t(`vendorWork.activity.title.${activity.kind}`, { name: activity.name || '' })
}

function activitySubline(activity) {
  const date = activity.date ? formatDay(activity.date, localeCode.value) : ''
  return t(`vendorWork.activity.sub.${activity.kind}`, { date })
}
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
.next-job { margin: 18px 0 0; overflow-wrap: anywhere; }
.answers { margin-top: 18px; }
/* `.kpis`, `.kpi` and `.card` are the design's, in `ivy/dash.css`. */
.kpi {
  text-decoration: none;
  color: inherit;
  transition: transform 0.15s, border-color 0.15s;
}

.kpi:hover {
  transform: translateY(-2px);
  border-color: var(--moss);
}

.kpi.danger strong {
  color: var(--rose-ink);
}

.section-line {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin: 26px 0 12px;
}

.section-line h2 {
  margin: 0;
  font-size: 22px;
}

.section-line p {
  margin: 3px 0 0;
  color: var(--ink-3);
  font-size: 13px;
}

.section-line a {
  color: var(--ivy);
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
}

.two-col {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.85fr);
  gap: 16px;
}

.card h3 {
  margin: 0 0 4px;
  font-size: 19px;
}

.lede {
  margin-bottom: 10px;
}

.activity {
  display: block;
  color: inherit;
  text-decoration: none;
  min-width: 0;
}

.activity:hover b {
  text-decoration: underline;
}

.text-link {
  display: inline-block;
  margin-top: 10px;
}

.error {
  color: var(--rose-ink);
}

.muted {
  color: var(--ink-3);
}

@media (max-width: 1000px) {
  .two-col {
    grid-template-columns: 1fr;
  }
}
</style>
