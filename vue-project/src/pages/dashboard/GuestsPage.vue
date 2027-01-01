<template>
  <div class="dash-page">
    <PageHeader :title="t('guests.title')" :subtitle="t('guests.subtitle')" />

    <div v-if="loading" class="d-card d-card-pad">
      {{ t("guests.loading") }}
    </div>

    <div v-else-if="error" class="d-card d-card-pad">
      <div class="empty-title">{{ t("guests.errorTitle") }}</div>
      <div class="empty-sub">{{ error }}</div>
      <div style="margin-top:12px;">
        <ButtonMain variant="main" @click="run">{{ t("guests.retry") }}</ButtonMain>
      </div>
    </div>

    <template v-else>
      <!-- Summary Stat Cards -->
      <div class="summary-row" v-if="totals.total > 0">
        <div class="summary-card">
          <div class="sc-accent accent-sage"></div>
          <div class="sc-icon ic-sage">&#128101;</div>
          <div class="sc-value">{{ totals?.total || 0 }}</div>
          <div class="sc-label">{{ t("guests.totalGuests") }}</div>
        </div>
        <div class="summary-card">
          <div class="sc-accent accent-green"></div>
          <div class="sc-icon ic-green">&#10003;</div>
          <div class="sc-value">{{ totals?.confirmed || 0 }}</div>
          <div class="sc-label">{{ t("guests.confirmed") }}</div>
        </div>
        <div class="summary-card">
          <div class="sc-accent accent-gold"></div>
          <div class="sc-icon ic-gold">&#9679;</div>
          <div class="sc-value">{{ totals?.pending || 0 }}</div>
          <div class="sc-label">{{ t("guests.pending") }}</div>
        </div>
        <div class="summary-card">
          <div class="sc-accent accent-blush"></div>
          <div class="sc-icon ic-blush">&#10007;</div>
          <div class="sc-value">{{ totals?.declined || 0 }}</div>
          <div class="sc-label">{{ t("guests.declined") }}</div>
        </div>
      </div>

      <AgencyPlanningCard v-if="onboardingStore.eventId" draft-only :event-id="String(onboardingStore.eventId)" />

      <RsvpPageCard v-if="isStaff && !isDemo" :event-id="String(eventId || '')" />

      <WaitingReplies v-if="!isDemo" :event-id="String(eventId || '')" @changed="run" />

      <GuestWishes v-if="isStaff && !isDemo" :event-id="String(eventId || '')" @changed="run" />

      <GuestsToolbar
        v-model="filters"
        :tables="tables"
        :sending="sending"
        :exporting="exporting"
        :has-guests="totals.total > 0"
        :can-import="!isDemo"
        :can-export="canExport"
        :can-excel="isStaff"
        :can-remind="!withoutInvitation"
        @add="openCreateModal"
        @import="importOpen = true"
        @remind="onRemind"
        @sendSeats="onSendSeats"
        @export="onExport"
        @excel="onExcel"
      />

      <!--
        INV-703: before the first reply. An event with no guests yet is the
        normal state right after publishing, not an error — say where the
        replies will appear and what can be done meanwhile.
      -->
      <section
        v-if="noGuestsYet"
        class="d-card d-card-pad empty-state"
        aria-labelledby="guests-empty-title"
        data-testid="guests-empty"
      >
        <h2 id="guests-empty-title" class="empty-title">{{ t(withoutInvitation ? "withoutInvitation.guestsTitle" : "guests.rsvpEmpty.title") }}</h2>
        <p class="empty-sub">{{ t(withoutInvitation ? "withoutInvitation.guestsBody" : "guests.rsvpEmpty.message") }}</p>
        <div class="empty-actions">
          <ButtonMain variant="main" @click="openCreateModal">{{ t("guests.addGuest") }}</ButtonMain>
          <ButtonMain v-if="!isDemo" variant="outline" data-testid="guests-empty-import" @click="importOpen = true">
            {{ t("guests.importGuests") }}
          </ButtonMain>
          <router-link
            v-if="!withoutInvitation"
            class="empty-link"
            :to="{ name: 'dashboard.invitation-links', params: { lang: route.params.lang || 'mk' } }"
            data-testid="guests-empty-share"
          >
            {{ t("guests.rsvpEmpty.share") }}
          </router-link>
        </div>
      </section>

      <div v-else-if="items.length === 0" class="d-card d-card-pad empty-state" data-testid="guests-no-match">
        <div class="empty-title" role="status">{{ t("guests.rsvpEmpty.noMatch") }}</div>
        <div class="empty-actions">
          <ButtonMain variant="outline" data-testid="guests-clear-filters" @click="filters = { ...GUEST_FILTERS }">
            {{ t("guests.clearFilters") }}
          </ButtonMain>
        </div>
      </div>

      <template v-else>
        <p v-if="noRepliesYet" class="rsvp-waiting" data-testid="guests-no-replies">
          {{ t(withoutInvitation ? "withoutInvitation.noReplies" : "guests.rsvpEmpty.noReplies") }}
        </p>
        <p v-if="filtered" class="list-note" role="status" data-testid="guests-matches">
          {{ t("guests.matches", { n: matches }) }}
        </p>
        <GuestsTable
          :rows="items"
          :filtered="filtered"
          :aria-busy="refreshing"
          :tables="tables"
          :totals="totals"
          :sent="sent"
          :can-send="canSend"
          @send="openSend"
          @changeTable="onChangeTable"
          @changeStatus="onChangeStatus"
          @remove="onRemove"
          @remove-household="openDeleteHousehold"
          @edit="openEditModal"
        />
        <div v-if="hasMore" class="list-more">
          <span class="list-note" data-testid="guests-shown">
            {{ t("guests.shownOf", { shown: items.length, total: listed }) }}
          </span>
          <p v-if="moreError" class="list-error" role="alert">{{ moreError }}</p>
          <ButtonMain variant="outline" :disabled="loadingMore || refreshing" data-testid="guests-more" @click="loadMore">
            {{ loadingMore ? t("listPager.loadingMore") : t("listPager.showMore") }}
          </ButtonMain>
        </div>
      </template>

      <p class="guests-who" data-testid="guests-who">
        <i class="bi bi-lock" aria-hidden="true"></i>
        {{ t("guests.rsvpEmpty.who") }}
      </p>
    </template>

    <AddGuestModal
      :open="modalOpen"
      :guest="editingGuest"
      :members="editingMembers"
      @close="closeModal"
      :error="guestSaveError"
      @submit="handleSubmit"
      @submit-household="handleSubmitHousehold"
    />

    <DeleteHouseholdModal
      :household="householdToDelete"
      :busy="deletingHousehold"
      :error="deleteHouseholdError"
      @close="householdToDelete = null"
      @confirm="onDeleteHousehold"
    />

    <RemindModal
      v-if="eventId"
      :open="remindOpen"
      :event-id="eventId"
      :guests="everybody"
      @close="remindOpen = false"
      @send="(guest) => openSend({ guest, kind: 'REMINDER' })"
      @sent="loadSent"
    />
    <SendLinkModal
      v-if="eventId"
      :open="!!messageToSend"
      :event-id="eventId"
      :guest="messageToSend?.guest"
      :kind="messageToSend?.kind"
      :invitation-url="invitationUrl"
      :event-name="eventName"
      @close="messageToSend = null"
      @sent="loadSent"
    />

    <GuestImportModal :open="importOpen" :event-id="eventId || ''" @close="importOpen = false" @imported="onImported" />
  </div>
</template>

<script setup>
import { mayFillTable } from "@/utils/partySize";
import { confirmDialog } from '@/composables/useConfirm'
import PageHeader from '@/components/ui/PageHeader.vue'
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { GUEST_FILTERS, useGuests } from "@/composables/useGuests";
import { eventsService } from "@/services/events.service";
import { guestsService } from "@/services/guests.service";
import { onboardingStore } from "@/store/onboarding.store";

import GuestsToolbar from "@/components/dashboard/guests/GuestsToolbar.vue";
import GuestsTable from "@/components/dashboard/guests/GuestsTable.vue";
import GuestWishes from "@/components/dashboard/guests/GuestWishes.vue";
import RsvpPageCard from '@/components/dashboard/guests/RsvpPageCard.vue'
import WaitingReplies from "@/components/dashboard/guests/WaitingReplies.vue";
import GuestImportModal from "@/components/dashboard/guests/GuestImportModal.vue";
import RemindModal from "@/components/dashboard/guests/RemindModal.vue";
import SendLinkModal from "@/components/dashboard/guests/SendLinkModal.vue";
import { useGuestMessages } from "@/composables/useGuestMessages";
import AddGuestModal from "@/components/dashboard/tables/AddGuestModal.vue";
import DeleteHouseholdModal from "@/components/dashboard/guests/DeleteHouseholdModal.vue";
import { getErrorMessage } from "@/services/apiError";
import { hasRole } from "@/services/auth.service";
import { saveBlob } from "@/composables/useGuestImport";
import { useToast } from "@/composables/useToast";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import AgencyPlanningCard from "@/components/agency/AgencyPlanningCard.vue";

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const modalOpen = ref(false);
const importOpen = ref(false);
const remindOpen = ref(false);
/** The whole list, read when a reminder is about to go to it. */
const everybody = ref([]);
/** `{ guest, kind }` while the couple is sending somebody their link. */
const messageToSend = ref(null);
const guestSaveError = ref("");
const editingGuest = ref(null);
const householdToDelete = ref(null);
const deletingHousehold = ref(false);
const deleteHouseholdError = ref("");
const sending = ref(false);
const exporting = ref(false);
const isStaff = hasRole("AGENCY") || hasRole("AGENCY_MEMBER");
const eventId = computed(() => onboardingStore.eventId);

/** Only a clear "no" hides the button; the server decides either way (AG-52). */
const canExport = ref(true);
watch(eventId, async (id) => {
  canExport.value = true;
  if (!id) return;
  try {
    const response = await eventsService.myAccess(id);
    const scopes = (response?.data ?? response)?.scopes;
    if (id === eventId.value && Array.isArray(scopes)) canExport.value = scopes.includes("guests:export");
  } catch { /* the button stays */ }
}, { immediate: true });

const { sent, canSend, withoutInvitation, invitationUrl, eventName, loadSent } = useGuestMessages(eventId);

/** The filters live in the address, so a reload or a shared link opens the same list. */
function filtersInAddress() {
  const { q, rsvp, table } = route.query;
  return {
    ...(typeof q === "string" && { q }),
    ...(["confirmed", "pending", "declined"].includes(rsvp) && { rsvp }),
    ...(typeof table === "string" && table && { table })
  };
}

function keepInAddress(chosen) {
  const query = { ...route.query };
  for (const [key, none] of Object.entries(GUEST_FILTERS)) {
    const value = chosen[key].trim();
    if (value === none) delete query[key];
    else query[key] = value;
  }
  router.replace({ query });
}

const {
  items,
  tables,
  totals,
  listed,
  matches,
  filters,
  filtered,
  loading,
  refreshing,
  loadingMore,
  hasMore,
  error,
  moreError,
  run,
  loadMore,
  loadEverybody,
  addGuest,
  updateGuest,
  updateTable,
  removeGuest,
  saveHousehold,
  removeHousehold,
  isDemo
} = useGuests({ initialFilters: filtersInAddress(), onFilters: keepInAddress });

/** Editing anybody in a household opens the whole of it: a page never holds a part. */
const editingMembers = computed(() => {
  const key = editingGuest.value?.householdKey;
  return key ? items.value.filter((g) => g.householdKey === key) : null;
});

// INV-703: nobody on the list at all (filters do not matter), and — once
// there are guests — nobody has answered yet (all added by hand, still pending).
const noGuestsYet = computed(() => (totals.value?.total || 0) === 0);
const noRepliesYet = computed(() =>
  !isDemo.value && (totals.value?.total || 0) > 0
  && (totals.value?.confirmed || 0) + (totals.value?.declined || 0) === 0
);

// Auto-open modal when navigated with ?action=add
watch(() => route.query.action, (action) => {
  if (action === "add" || action === "import") {
    if (action === "add") openCreateModal();
    else importOpen.value = true;
    const { action: _done, ...query } = route.query;
    router.replace({ query });
  }
}, { immediate: true });

function openCreateModal() {
  editingGuest.value = null;
  modalOpen.value = true;
}

function openEditModal(guest) {
  editingGuest.value = guest;
  modalOpen.value = true;
}

function closeModal() {
  guestSaveError.value = "";
  modalOpen.value = false;
  editingGuest.value = null;
}

async function handleSubmit(payload) {
  // A refused save keeps the form open with the reason in it; closing it
  // looked like success and the change was simply gone.
  guestSaveError.value = "";
  try {
    if (payload.id) {
      const { id, ...body } = payload;
      await updateGuest(id, body);
    } else {
      await addGuest(payload);
    }
    closeModal();
  } catch (failure) {
    guestSaveError.value = getErrorMessage(failure);
  }
}

async function handleSubmitHousehold({ key, body }) {
  guestSaveError.value = "";
  try {
    await saveHousehold(key, body);
    closeModal();
  } catch (failure) {
    guestSaveError.value = getErrorMessage(failure);
  }
}

function openDeleteHousehold(household) {
  deleteHouseholdError.value = "";
  householdToDelete.value = household;
}

async function onDeleteHousehold(withMembers) {
  deletingHousehold.value = true;
  try {
    await removeHousehold(householdToDelete.value.key, withMembers);
    householdToDelete.value = null;
  } catch (failure) {
    deleteHouseholdError.value = getErrorMessage(failure);
  } finally {
    deletingHousehold.value = false;
  }
}

/** Everybody who has not answered, not only those on screen. */
async function onRemind() {
  try {
    everybody.value = await loadEverybody();
    remindOpen.value = true;
  } catch (e) {
    toast.error(getErrorMessage(e));
  }
}

async function onImported({ created, filled = 0, unchanged = 0, skipped = 0 }) {
  toast.success(t("guestImport.done", { created, linked: filled + unchanged, skipped }));
  await run();
}

async function onExcel() {
  if (exporting.value || !eventId.value) return;
  exporting.value = true;
  try {
    saveBlob(await guestsService.exportExcel(eventId.value), "guests.xlsx");
  } catch (e) {
    toast.error((e?.status ?? e?.response?.status) === 403 ? t("guests.excelNeedsPlan") : getErrorMessage(e));
  } finally {
    exporting.value = false;
  }
}

async function onExport() {
  if (exporting.value || !eventId.value) return;
  exporting.value = true;
  try {
    const blob = await guestsService.exportPdf(eventId.value);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "guests.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (e) {
    console.error("Export failed", e);
  } finally {
    exporting.value = false;
  }
}

function openSend({ guest, kind }) {
  remindOpen.value = false;
  messageToSend.value = { guest, kind };
}

/** Emails everybody with a table where they sit. Not a reminder to answer. */
async function onSendSeats() {
  if (sending.value || !eventId.value) return;
  if (!(await confirmDialog(t("guests.confirmSendSeats"), { confirmLabel: t("common.send") }))) return;
  sending.value = true;
  try {
    const result = await guestsService.sendNotification(eventId.value, locale.value);
    const { totalSent: count = 0 } = result?.data ?? result ?? {};
    toast.success(t("guests.seatsSent", { n: count }));
  } catch (e) {
    toast.error(getErrorMessage(e));
  } finally {
    sending.value = false;
  }
}

async function onChangeTable({ guestId, tableId }) {
  const people = items.value.find((g) => g.id === guestId)?.people ?? 1;
  // Said no: the list again, so the choice goes back to the table the guest has.
  if (!(await mayFillTable(tables.value.find((one) => one.id === tableId), people, t))) return run();
  await updateTable(guestId, tableId);
}

async function onChangeStatus({ guestId, status }) {
  await guestsService.updateStatus(guestId, { inviteStatus: status.toUpperCase() });
  await run();
}

async function onRemove(guestId) {
  // One click used to delete a guest outright, RSVP and all.
  const guest = items.value.find((g) => g.id === guestId);
  if (!(await confirmDialog(t("guests.confirmRemove", { name: guest?.name || "" }), { danger: true, confirmLabel: t("common.remove") }))) return;
  await removeGuest(guestId);
}
</script>

<style scoped>
.d-card {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
}

.d-card-pad {
  padding: 24px;
}

.empty-state {
  text-align: center;
  padding: 48px 24px;
}

.empty-actions {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 12px;
}

.empty-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--dash-charcoal);
  text-decoration: underline;
}

.empty-link:focus-visible { outline: 3px solid var(--dash-charcoal); outline-offset: 2px; }

.rsvp-waiting {
  margin: 0 0 12px;
  padding: 10px 14px;
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  background: var(--dash-cream-card);
  font-size: 13px;
  color: var(--dash-charcoal);
}

.list-note {
  margin: 0;
  font-size: 13px;
  color: var(--dash-muted);
}

.list-more {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 16px 0;
}

.list-error {
  margin: 0;
  font-size: 13px;
  color: var(--danger, #b3261e);
}

.guests-who {
  margin: 16px 0 0;
  font-size: 12px;
  color: var(--dash-muted);
  overflow-wrap: anywhere;
}

.empty-title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 400;
  font-size: 18px;
  color: var(--dash-charcoal);
}

.empty-sub {
  max-width: 560px;
  margin-left: auto;
  margin-right: auto;
  margin-bottom: 0;
  margin-top: 6px;
  font-size: 13px;
  color: var(--dash-muted);
}

/* Summary Cards */
.summary-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.summary-card {
  background: var(--dash-cream-card);
  border: 1px solid var(--dash-cream-border);
  border-radius: var(--dash-radius);
  padding: 18px 20px;
  position: relative;
  overflow: hidden;
  transition: all 0.22s;
}

.summary-card:hover {
  border-color: var(--dash-sage-pale);
  box-shadow: var(--dash-shadow-md);
  transform: translateY(-2px);
}

.sc-accent {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  border-radius: var(--dash-radius) var(--dash-radius) 0 0;
}

.accent-sage { background: linear-gradient(90deg, var(--dash-sage-light), var(--dash-sage-pale)); }
.accent-green { background: linear-gradient(90deg, var(--brand), var(--brand-soft)); }
.accent-gold { background: linear-gradient(90deg, var(--dash-gold), var(--dash-gold-light)); }
.accent-blush { background: linear-gradient(90deg, var(--dash-blush), #d4b0a8); }

.sc-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  margin-bottom: 10px;
}

.ic-sage { background: rgba(90, 122, 82, 0.1); }
.ic-green { background: rgba(90, 122, 82, 0.12); color: var(--dash-sage); }
.ic-gold { background: rgba(184, 149, 78, 0.1); }
.ic-blush { background: rgba(196, 150, 142, 0.12); }

.sc-value {
  font-family: var(--font-display);
  font-size: 36px;
  font-weight: 400;
  line-height: 1;
  color: var(--dash-charcoal);
}

.sc-label {
  font-size: 10.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--dash-muted);
  font-weight: 600;
  margin-top: 6px;
}

.summary-row > *:nth-child(1) { animation: fadeUp 0.4s 0.05s ease both; }
.summary-row > *:nth-child(2) { animation: fadeUp 0.4s 0.1s ease both; }
.summary-row > *:nth-child(3) { animation: fadeUp 0.4s 0.15s ease both; }
.summary-row > *:nth-child(4) { animation: fadeUp 0.4s 0.2s ease both; }

@keyframes fadeUp {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 1100px) {
  .summary-row { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 640px) {
  .summary-row { grid-template-columns: 1fr; }
}
</style>
