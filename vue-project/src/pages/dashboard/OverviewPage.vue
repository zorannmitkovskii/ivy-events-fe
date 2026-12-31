<template>
  <div v-if="!hasEvent" class="page">
    <EmptyState :title="t('setup.noEventTitle')" :body="t('setup.noEventBody')">
      <template #action>
        <router-link class="btn btn-primary" :to="{ name: 'EventCategoryPage', params: { lang: locale } }">{{ t('setup.noEventAction') }}</router-link>
      </template>
    </EmptyState>
    <SaveTheDateCard />
  </div>
  <div v-else class="page">
    <WithoutInvitationCard
      v-if="event.withoutInvitation"
      :client="event.client"
      :offer-guests="may.addGuests && overview.guestsCounted && !overview.totalGuests"
      :may-add-invitation="may.editInvitation"
    />
    <!-- The next step while the invitation is still a draft -->
    <PublishCallout v-if="event.canPublish" :category="event.category" />
    <SetupChecklist
      v-if="showSetup"
      :has-design="event.hasDesign"
      :has-date="!!event.rawDate"
      :guests="overview.totalGuests || 0"
      :published="event.status === 'ACTIVE'"
      :answers="(overview.rsvp?.confirmed || 0) + (overview.rsvp?.declined || 0)"
    />

    <SaveTheDateCard />

    <!-- Hero Banner with countdown -->
    <OverviewHeader :event="event" :progress="overview.progress" />

    <!-- 4 Stat Cards -->
    <div class="stats-row">
      <StatCard
        v-if="may.guests"
        :title="t('overview.totalGuests')"
        :value="overview.totalGuests"
        icon="&#128101;"
        accent="sage"
        :meta="overview.guestsMeta"
      />
      <StatCard
        v-if="may.budget"
        :title="t('overview.budgetRemaining')"
        :value="budgetDisplay"
        icon="&#128176;"
        accent="gold"
        :badge="budgetBadge"
        badge-type="warn"
      />
      <StatCard
        v-if="may.seating"
        :title="t('overview.tablesSeated')"
        :value="tablesDisplay"
        icon="&#9638;"
        accent="blush"
        :badge="tablesBadge"
        badge-type="up"
      />
      <StatCard
        :title="t('overview.activeTasks')"
        :value="overview.tasks?.length || 0"
        icon="&#10003;"
        accent="sky"
        :subtext="tasksSub"
      />
    </div>

    <!-- Charts Row: Budget + RSVP donut -->
    <div v-if="may.budget || may.guests" class="charts-grid">
      <BudgetStatusCard v-if="may.budget" :budget="overview.budget" />
      <RsvpSummaryCard v-if="may.guests" :rsvp="overview.rsvp" />
    </div>

    <!-- Bottom Row: Tasks + Seating -->
    <div class="tasks-grid">
      <UpcomingTasksCard :tasks="overview.tasks" :catch-up="overview.catchUpTasks" />
      <TablesAssignedCard
        v-if="may.seating"
        :assigned="overview.tablesAssigned"
        :total="overview.tablesTotal"
        :assigned-guests="overview.assignedGuests"
        :total-guests="overview.totalGuests"
        :declined-guests="overview.rsvp?.declined || 0"
        :tables="overview.tablesRaw"
      />
    </div>

    <!-- Gallery preview -->
    <GalleryPreviewCard
      :images="overview.galleryImages"
      :total="overview.galleryTotal"
      :state="overview.galleryState"
      @retry="loadGalleryPreview"
    />

    <!-- Banner -->
    <OnTrackBanner
      :percent="overview.progress"
      :message="overview.progressMessage"
    />
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useOverview } from "@/composables/useOverview";
import { formatMoney, DEFAULT_CURRENCY } from "@/utils/agencyFormat";

import SaveTheDateCard from "@/components/save-the-date/SaveTheDateCard.vue";
import OverviewHeader from "@/components/dashboard/overview/OverviewHeader.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import SetupChecklist from "@/components/dashboard/overview/SetupChecklist.vue";
import { onboardingStore } from "@/store/onboarding.store";
import { EventCategoryEnum } from "@/enums/EventCategory";
import { hasRole } from "@/services/auth.service";
import WithoutInvitationCard from "@/components/dashboard/overview/WithoutInvitationCard.vue";
import PublishCallout from "@/components/dashboard/overview/PublishCallout.vue";
import StatCard from "@/components/dashboard/overview/StatCard.vue";
import BudgetStatusCard from "@/components/dashboard/overview/BudgetStatusCard.vue";
import RsvpSummaryCard from "@/components/dashboard/overview/RsvpSummaryCard.vue";
import UpcomingTasksCard from "@/components/dashboard/overview/UpcomingTasksCard.vue";
import TablesAssignedCard from "@/components/dashboard/overview/TablesAssignedCard.vue";
import GalleryPreviewCard from "@/components/dashboard/overview/GalleryPreviewCard.vue";
import OnTrackBanner from "@/components/dashboard/overview/OnTrackBanner.vue";

const { t, locale } = useI18n();
const { event, overview, may, loadGalleryPreview } = useOverview();

const hasEvent = computed(() => !!onboardingStore.eventId);
// The couple's own way there; for an agency's staff the package is not theirs
// to buy, and an event that is over has nothing left to set up.
const showSetup = computed(() =>
  event.value.loaded
  && ['DRAFT', 'PENDING', 'ACTIVE'].includes(event.value.status)
  && onboardingStore.selectedCategory !== EventCategoryEnum.GALLERY
  && !hasRole("AGENCY") && !hasRole("AGENCY_MEMBER"));

const budgetDisplay = computed(() => {
  const b = overview.value.budget;
  if (!b) return "0";
  // In the event's own currency (denars by default), in the page's language.
  return formatMoney(b.remaining || 0, b.currency || DEFAULT_CURRENCY, locale.value);
});

const budgetBadge = computed(() => {
  const b = overview.value.budget;
  if (!b || !b.total) return "";
  const pct = Math.round(((b.used || 0) / b.total) * 100);
  return `${pct}% ${t("overview.spent")}`;
});

const tablesDisplay = computed(() => {
  return `${overview.value.tablesAssigned || 0}/${overview.value.tablesTotal || 0}`;
});

const tablesBadge = computed(() => {
  const total = overview.value.tablesTotal || 0;
  const assigned = overview.value.tablesAssigned || 0;
  if (!total) return "";
  return `${Math.round((assigned / total) * 100)}% ${t("overview.seated")}`;
});

const tasksSub = computed(() => {
  const done = (overview.value.tasks || []).filter((task) => task.done).length;
  return done ? t("overview.deadlinesDone", { count: done }) : "";
});
</script>

<style src="@/assets/styles/dashboard.css"></style>
