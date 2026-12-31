<template>
  <DashShell>
    <template #side="{ close }">
      <SidebarNav @close="close" @navigate="close" />
    </template>

    <template #top="{ toggle }">
      <DashTopBar current="event" :search-hint="t('dash.searchEvent')" @toggle="toggle">
        <!-- Somebody of an agency moves between its events, clients and tasks from here too (AG-125). -->
        <template v-if="inAgency" #search>
          <WorkspaceSearch :search="search" :recent="recent" :placeholder="t('dash.searchAgency')" @select="open" />
        </template>
        <template v-if="!onAccountPage()" #action>
          <!-- While nobody can open the invitation, publishing is the main thing to do. -->
          <router-link
            v-if="canPublish"
            class="btn btn-primary btn-sm"
            :to="{ name: 'dashboard.packages', params: { lang } }"
            data-testid="top-publish"
          >{{ t('publishStep.cta') }}</router-link>
          <!-- TD-06 §6: straight into the editor of the event's invitation
               (the choice of design only while there is none). -->
          <router-link
            v-if="withoutInvitation"
            class="btn btn-sm btn-primary"
            :to="pickerTo"
            data-testid="top-add-invitation"
          >{{ t('agencyWork.invitation.add') }}</router-link>
          <a
            v-else-if="!isGallery"
            class="btn btn-sm"
            :class="canPublish ? 'btn-ghost top-edit' : 'btn-primary'"
            :href="editorHref()"
            data-testid="top-edit-invitation"
            @click.prevent="openEditor()"
          >{{ t('overview.editInvitation') }}</a>
        </template>
      </DashTopBar>
      <WorkspaceStrip
        v-if="!onAccountPage()"
        :kind="workspaceHeader.agency ? 'agency' : 'personal'"
        :agency="workspaceHeader.agency"
        :event="workspaceHeader.event"
        :lead="workspaceHeader.lead"
      />
    </template>

    <!--
      Keyed by the event so switching remounts the page under it. The routes
      carry no eventId — every page reads it from the store on mount — so
      without this the guest list of the event you just left stays on screen.
    -->
    <!-- INV-703: a link named an event this person cannot open; say so rather
         than quietly showing the event that was selected before. -->
    <div v-if="eventLinkNotice" class="event-link-notice" role="alert" data-testid="event-link-notice">
      <p>{{ t('dash.eventLink.refused') }}</p>
      <button type="button" class="event-link-dismiss" @click="dismissEventLinkNotice">
        {{ t('dash.eventLink.dismiss') }}
      </button>
    </div>
    <!-- Signed in before the e-mail was confirmed: a reminder, never a wall. -->
    <EmailVerifyBanner />
    <AgencyApplicationBanner />
    <router-view :key="onboardingStore.eventId" />
  </DashShell>
</template>

<script setup>
import { computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DashShell from '@/components/dashboard/shell/DashShell.vue'
import DashTopBar from '@/components/dashboard/shell/DashTopBar.vue'
import WorkspaceSearch from '@/components/dashboard/shell/WorkspaceSearch.vue'
import WorkspaceStrip from '@/components/dashboard/shell/WorkspaceStrip.vue'
import SidebarNav from '@/components/layout/SidebarNav.vue'
import AgencyApplicationBanner from '@/components/agency/AgencyApplicationBanner.vue'
import EmailVerifyBanner from '@/components/auth/EmailVerifyBanner.vue'
import { onboardingStore } from '@/store/onboarding.store'
import { hasRole, isAuthenticated } from '@/services/auth.service'
import { resolveCurrentEvent, eventLinkNotice, dismissEventLinkNotice } from '@/services/eventSelection.service'
import { EventCategoryEnum } from '@/enums/EventCategory.js'
import { workspaceHeader } from '@/store/workspaceHeader.store'
import { worksInAnAgency } from '@/router/landing'
import { useAgencySearch } from '@/composables/useAgencySearch'
import { canOfferPublish } from '@/utils/publishStep'
import { useInvitationEditorLink } from '@/composables/useInvitationEditorLink'

/** The sections a gallery-only event is still allowed to open; its package is paid for on one of them. */
const GALLERY_ALLOWED = ['/events/gallery', '/events/packages', '/events/settings', '/events/invitation-links']

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')
const { search, recent, open } = useAgencySearch()
const inAgency = worksInAnAgency()
const { editorHref, openEditor, pickerTo, withoutInvitation } = useInvitationEditorLink()

const isGallery = computed(() => onboardingStore.selectedCategory === EventCategoryEnum.GALLERY)

const canPublish = computed(() => canOfferPublish({
  status: onboardingStore.eventStatus,
  category: onboardingStore.selectedCategory,
  hasInvitation: !!onboardingStore.invitationName,
}))

/** The account page borrows this frame and is about no event. */
const onAccountPage = () => route.name === 'account'

/** A gallery product has no guest list or seating plan to send anyone to. */
function redirectGalleryIfNeeded() {
  if (!isGallery.value || onAccountPage()) return
  if (GALLERY_ALLOWED.some((allowed) => route.path.includes(allowed))) return
  router.replace(`/${lang.value}/dashboard/events/gallery`)
}

onMounted(async () => {
  // Landing here with nothing selected — a bookmark, a reload after the pick
  // was cleared. Ask which events exist rather than reading the token: since
  // IVY-101 the token no longer carries them. Several to choose from means the
  // choice is the person's, so they go to the workspace.
  if (!onboardingStore.eventId && isAuthenticated()) {
    const { eventId, eventCount } = await resolveCurrentEvent()
    if (!eventId && eventCount > 1 && !onAccountPage()) {
      const agency = hasRole('AGENCY') || hasRole('AGENCY_MEMBER')
      router.replace(agency ? `/${lang.value}/agency/events` : `/${lang.value}/organizer`)
      return
    }
  }
  redirectGalleryIfNeeded()
})

watch(isGallery, redirectGalleryIfNeeded)
</script>

<style scoped>
/* On a phone the bar has room for one action, and publishing is it. */
@media (max-width: 640px) {
  .top-edit { display: none; }
}
.event-link-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin: 0 0 16px;
  padding: 12px 16px;
  border: 1px solid #e0b252;
  border-left-width: 4px;
  border-radius: 10px;
  background: #fff8e6;
  color: #4a3a12;
  font-size: 14px;
}
.event-link-notice p { margin: 0; min-width: 0; overflow-wrap: anywhere; }
.event-link-dismiss {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid #b08d57;
  border-radius: 8px;
  background: #fff;
  color: #1a1a1a;
  font-weight: 600;
  cursor: pointer;
}
.event-link-dismiss:focus-visible { outline: 3px solid #1a1a1a; outline-offset: 2px; }

@media (max-width: 480px) {
  /* Menu, logo, two icons and this button share 390px. */
  .btn { padding-inline: 12px; font-size: 13px; }
}
</style>
