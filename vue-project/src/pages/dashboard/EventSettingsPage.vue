<template>
  <div class="dash-page">
    <PageHeader :title="t('settings.title')" :subtitle="t('settings.subtitle')">
      <template #actions>
        <div v-if="event && !loading && !isGallery" class="header-actions">
        <ButtonMain
        variant="gold"
        @click="goToPackages"
        >
        {{ t('cpay.upgrade') }}
        </ButtonMain>
        <ButtonMain
        v-if="!invitationDesign"
        variant="main"
        :disabled="saving"
        @click="saveEvent"
        >
        {{ saving ? t("settings.saving") : t("settings.save") }}
        </ButtonMain>
        </div>
      </template>
    </PageHeader>

    <!-- Save feedback -->
    <div v-if="saveSuccess" class="save-toast success-toast">
      <i class="bi bi-check-circle-fill"></i> {{ t("settings.saved") }}
    </div>
    <div v-if="saveError" class="save-toast error-toast">
      <i class="bi bi-exclamation-circle-fill"></i> {{ saveError }}
    </div>

    <div v-if="loading" class="s-card s-card-pad">
      {{ t("settings.loading") }}
    </div>

    <div v-else-if="error" class="s-card s-card-pad">
      <div class="empty-title">{{ t("settings.errorTitle") }}</div>
      <div class="empty-sub">{{ error }}</div>
      <div style="margin-top: 12px">
        <ButtonMain variant="main" @click="loadEvent">{{ t("settings.retry") }}</ButtonMain>
      </div>
    </div>

    <template v-else-if="form">
      <!-- TD-06 §6: only the event's own settings. The programme, the story,
           the collage and the event details are the invitation's, edited in
           its editor (the menu's pages show them). -->
      <SettingsDetailsTab
        :form="form"
        :is-gallery="isGallery"
        :saving="saving"
        :locked="!!invitationDesign"
        @save="saveEvent"
        @edit-invitation="editInvitation()"
        @edit-in-invitation="editInvitation('info')"
        @go-packages="goToPackages"
      />
      <EventChangeCard v-if="eventId && !isGallery" ref="changeCard" :event-id="String(eventId)" @changed="onChanged" @closed="savesAfterMove = false" />
      <EventAddressSection v-if="!isGallery && eventId" :event-id="String(eventId)" />
      <AgencyPlanningCard v-if="eventId" :event-id="String(eventId)" />
      <LeadOrganizerCard v-if="eventId && isAgencyOwner" :event-id="String(eventId)" />
      <EventTransferCard v-if="eventId" :event-id="String(eventId)" />
    </template>
  </div>
</template>

<script setup>
import { getErrorMessage } from "@/services/apiError";
import PageHeader from '@/components/ui/PageHeader.vue'
import { ref, onMounted, computed } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { eventsService } from "@/services/events.service";
import { onboardingStore, setSelectedCategory } from "@/store/onboarding.store";
import { EventCategoryEnum } from "@/enums/EventCategory";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import SettingsDetailsTab from "@/components/dashboard/settings/SettingsDetailsTab.vue";
import EventChangeCard from "@/components/dashboard/change/EventChangeCard.vue";
import AgencyPlanningCard from "@/components/agency/AgencyPlanningCard.vue";
import LeadOrganizerCard from "@/components/agency/LeadOrganizerCard.vue";
import { useAgencyRole } from "@/composables/useAgencyRole";
import EventTransferCard from "@/components/deals/EventTransferCard.vue";
import EventAddressSection from "@/components/dashboard/settings/EventAddressSection.vue";
import { designOfEvent, invitationEditorRoute } from "@/utils/invitationEditorLink";

const { t, locale } = useI18n();
const { isOwner: isAgencyOwner } = useAgencyRole();
const router = useRouter();

const event = ref(null);
const form = ref(null);
const loading = ref(false);
const error = ref(null);
const saving = ref(false);
const saveSuccess = ref(false);
const saveError = ref(null);

const eventId = ref(onboardingStore.eventId);

const isGallery = computed(() => onboardingStore.selectedCategory === EventCategoryEnum.GALLERY);

// The design of the event's invitation; empty while it has none (TD-06 §6).
const invitationDesign = computed(() =>
  event.value && event.value.id !== "demo" ? designOfEvent(event.value) : ""
);

function buildForm(ev) {
  const loc = ev.location || {};
  const isObj = typeof loc === "object" && loc !== null;

  return {
    name: ev.name || "",
    date: formatDateForInput(ev.date || ev.eventDate),
    category: ev.categoryType || ev.category || "",
    lang: ev.lang || locale.value || "mk",
    invitationUrl: ev.invitationUrl || "",
    galleryUrl: ev.galleryUrl || "",
    locationObj: {
      name: isObj ? (loc.name || "") : (typeof loc === "string" ? loc : ""),
      address: isObj ? (loc.addressLine || "") : "",
      lat: isObj ? (loc.latitude ?? null) : null,
      lng: isObj ? (loc.longitude ?? null) : null,
      placeId: null,
    },
  };
}

function formatDateForInput(raw) {
  if (!raw) return "";
  try {
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw;
    return d.toISOString().split("T")[0];
  } catch {
    return raw;
  }
}

async function loadEvent() {
  loading.value = true;
  error.value = null;

  try {
    // Having no event is the condition this sample is for. Comparing to the
    // literal "demo" never matched a real store value, so the page fell
    // through and asked the API for the event with an empty id.
    if (!eventId.value) {
      const demo = {
        id: "demo",
        name: "The Annual Gala",
        date: "2024-10-24",
        location: "Grand Ballroom, Skopje",
        category: "Weddings",
        lang: "mk",
        invitationUrl: `${window.location.origin}/${locale.value}/invitations/coastal-breeze?event=demo`,
        galleryUrl: `${window.location.origin}/${locale.value}/gallery?eventId=demo`
      };
      event.value = demo;
      form.value = buildForm(demo);
      return;
    }

    const id = eventId.value;
    const data = await eventsService.getById(id);
    if (id !== eventId.value) return; // another event was chosen meanwhile (ST-02)
    event.value = data;
    form.value = buildForm(data);

    const cat = data?.categoryType || data?.category || "";
    if (cat) {
      const upper = cat.toUpperCase().replace(/\s+/g, "_");
      const match = Object.values(EventCategoryEnum).find(v => v === upper);
      setSelectedCategory(match || cat);
    }
  } catch (e) {
    error.value = getErrorMessage(e);
  } finally {
    loading.value = false;
  }
}

// Another date is first shown with what follows it (AG-48); the rest of the form is saved after it.
const changeCard = ref(null);
const savesAfterMove = ref(false);

function onChanged({ impact, moved }) {
  if (!moved || !form.value) return;
  form.value.date = impact.date;
  event.value = { ...event.value, date: impact.date };
  if (savesAfterMove.value) {
    savesAfterMove.value = false;
    saveEvent();
  }
}

async function saveEvent() {
  if (!form.value || saving.value) return;
  if (changeCard.value?.takeOver(form.value.date)) {
    savesAfterMove.value = true;
    return;
  }
  saving.value = true;
  saveSuccess.value = false;
  saveError.value = null;

  try {
    const loc = form.value.locationObj || {};
    const hasLocation = loc.address || loc.name || loc.lat != null;

    const payload = {
      name: form.value.name,
      date: form.value.date,
      location: hasLocation ? {
        name: loc.name || loc.address || "",
        type: null,
        postalCode: null,
        addressLine: loc.address || "",
        city: null,
        countryIso3: null,
        latitude: loc.lat ?? null,
        longitude: loc.lng ?? null,
        photoUrl: null,
        googleMapsUrl: null,
        description: null,
        capacity: null,
        openingHours: null,
        notes: null,
        contact: null,
        isActive: true,
      } : null,
      lang: form.value.lang,
    };

    await eventsService.update(eventId.value, payload);
    saveSuccess.value = true;
    setTimeout(() => { saveSuccess.value = false; }, 3000);
  } catch (e) {
    saveError.value = getErrorMessage(e);
    setTimeout(() => { saveError.value = null; }, 4000);
  } finally {
    saving.value = false;
  }
}

function goToPackages() {
  router.push({ name: "dashboard.packages", params: { lang: locale.value } });
}

/**
 * "Edit invitation" / "Edit in the invitation": the editor of this event's
 * invitation, at a section when one is named; the choice of design while the
 * event has no invitation yet.
 */
function editInvitation(section) {
  if (!invitationDesign.value) {
    router.push({ name: "dashboard.invitations", params: { lang: locale.value }, query: { from: 'dashboard' } });
    return;
  }
  router.push(invitationEditorRoute({ lang: locale.value, design: invitationDesign.value, eventId: eventId.value, section }));
}

onMounted(loadEvent);
</script>

<style scoped>

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

/* Cards */
.s-card {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 24px;
}

.s-card-pad {
  padding: 20px 24px;
}

/* Save toast */
.save-toast {
  padding: 12px 16px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}

.success-toast {
  background: var(--dash-sage-ghost);
  color: var(--dash-sage);
}

.error-toast {
  background: var(--dash-blush-pale);
  color: #9a5e56;
}

.empty-title {
  font-family: var(--font-display);
  font-weight: 400;
  font-size: 18px;
  color: var(--dash-charcoal);
}

.empty-sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--dash-muted);
}

@media (max-width: 640px) {
  
  .s-card {
    padding: 18px 16px;
  }

}
</style>
