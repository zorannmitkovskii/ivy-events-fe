<template>
  <div class="dash-page">
    <PageHeader :title="t('tables.title')" :subtitle="t('tables.subtitle')" />
    <PlanningNotice />

    <div class="view-switch" role="tablist" :aria-label="t('tables.title')">
      <button
        role="tab"
        :aria-selected="view === 'list'"
        :class="{ on: view === 'list' }"
        @click="view = 'list'"
      >{{ t("tables.listView") }}</button>
      <button
        role="tab"
        :aria-selected="view === 'plan'"
        :class="{ on: view === 'plan' }"
        @click="view = 'plan'"
      >{{ t("tables.planView") }}</button>
    </div>

    <div v-if="view === 'list' && toFree.length" class="to-free" role="status" data-testid="to-free">
      <span>{{ t("tables.toFreeNote", { n: toFreePeople }, toFreePeople) }}</span>
      <button v-for="table in toFree" :key="table.id" type="button" @click="selectedTableId = table.id">{{ table.name }} ({{ table.declined }})</button>
    </div>

    <SeatingEditor v-if="view === 'plan' && eventId" :event-id="eventId" />

    <TablesLayout v-else>
      <template #actions>
        <ButtonMain variant="main" @click="tableModalOpen = true">
          {{ t("tables.addTable") }}
        </ButtonMain>
        <ButtonMain variant="outline" @click="guestModalOpen = true">
          {{ t("tables.addGuest") }}
        </ButtonMain>
        <ButtonMain variant="outline" :disabled="exporting" @click="onExport">
          {{ exporting ? t("guests.exporting") : t("tables.printExport") }}
        </ButtonMain>
        <ButtonMain variant="gold" :disabled="sending" @click="sendNotification">
          {{ sending ? t("overview.sending") : t("tables.sendNotification") }}
        </ButtonMain>
      </template>

      <template #left>
        <TableListCard
          :tables="tablesForList"
          :selectedId="selectedTableId"
          @select="selectedTableId = $event"
        />
      </template>

      <template #right>
        <div v-if="loading" class="card card-pad">{{ t('common.loading') }}</div>
        <div v-else-if="error" class="card card-pad">{{ error }}</div>

        <GuestAssignmentCard
          v-else
          :guests="guests"
          :tables="tables"
          @add-guest="guestModalOpen = true"
          @change-table="onChangeTable"
          @remove="onRemoveGuest"
          @edit="openEditGuest"
        />
      </template>
    </TablesLayout>

    <AddTableModal
      v-if="view === 'list'"
      :open="tableModalOpen"
      :nextNumber="nextTableNumber"
      @close="tableModalOpen = false"
      @submit="handleAddTable"
    />

    <AddGuestModal
      v-if="view === 'list'"
      :open="guestModalOpen"
      :guest="editingGuest"
      @close="closeGuestModal"
      :error="guestSaveError"
      @submit="handleAddGuest"
    />
  </div>
</template>

<script setup>
import { confirmDialog } from '@/composables/useConfirm'
import { mayFillTable } from '@/utils/partySize'
import PageHeader from '@/components/ui/PageHeader.vue'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import { computed, onMounted, ref } from "vue";
import { getErrorMessage } from "@/services/apiError";
import { useI18n } from "vue-i18n";
import { useTablesSeating } from "@/composables/useTablesSeating";

import ButtonMain from "@/components/generic/ButtonMain.vue";
import { guestsService } from "@/services/guests.service";
import { onboardingStore } from "@/store/onboarding.store";
import TablesLayout from "@/components/dashboard/tables/TablesLayout.vue";
import TableListCard from "@/components/dashboard/tables/TableListCard.vue";
import GuestAssignmentCard from "@/components/dashboard/tables/GuestAssignmentCard.vue";
import AddGuestModal from "@/components/dashboard/tables/AddGuestModal.vue";
import AddTableModal from "@/components/dashboard/tables/AddTableModal.vue";
import SeatingEditor from "@/components/dashboard/tables/SeatingEditor.vue";

const { t } = useI18n();

/** The list view is what people use today and works; the plan is the new way
 *  to do the same thing. A tab rather than a replacement. */
const view = ref("list");
const eventId = computed(() => onboardingStore.eventId || "");

const guestModalOpen = ref(false);
const tableModalOpen = ref(false);
const editingGuest = ref(null);
const sending = ref(false);
const exporting = ref(false);

const {
  loading, error, tables, guests, unassignedPeople, selectedTableId,
  load, addTable, addGuest, updateGuest, changeTable, removeGuest
} = useTablesSeating();

onMounted(load);

const guestSaveError = ref("");

async function onRemoveGuest(guestId) {
  const guest = guests.value.find((g) => g.id === guestId);
  if (!(await confirmDialog(t("guests.confirmRemove", { name: guest?.name || "" }), { danger: true, confirmLabel: t("common.remove") }))) return;
  await removeGuest(guestId);
}

async function onChangeTable(change) {
  const people = guests.value.find((g) => g.id === change.guestId)?.people ?? 1;
  if (!(await mayFillTable(tables.value.find((one) => one.id === change.tableId), people, t))) return load();
  await changeTable(change);
}

/** Tables where somebody who will not come still has a place. */
const toFree = computed(() => tables.value.filter((table) => table.declined));
const toFreePeople = computed(() => toFree.value.reduce((sum, table) => sum + table.declined, 0));

const nextTableNumber = computed(() => tables.value.length + 1);

const tablesForList = computed(() => {
  return [
    {
      id: "unassigned",
      name: t("tables.unassigned"),
      capacity: Math.max(unassignedPeople.value, 1),
      assigned: unassignedPeople.value
    },
    ...tables.value
  ];
});

async function handleAddTable(payload) {
  await addTable(payload);
  tableModalOpen.value = false;
}

async function handleAddGuest(payload) {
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
    closeGuestModal();
  } catch (failure) {
    guestSaveError.value = getErrorMessage(failure);
  }
}

function openEditGuest(guest) {
  editingGuest.value = guest;
  guestModalOpen.value = true;
}

function closeGuestModal() {
  guestSaveError.value = "";
  guestModalOpen.value = false;
  editingGuest.value = null;
}

async function onExport() {
  const eventId = onboardingStore.eventId;
  if (exporting.value || !eventId) return;
  exporting.value = true;
  try {
    const blob = await guestsService.exportPdf(eventId);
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

async function sendNotification() {
  const eventId = onboardingStore.eventId;
  if (sending.value || !eventId) return;
  sending.value = true;
  try {
    await guestsService.sendNotification(eventId);
  } finally {
    sending.value = false;
  }
}
</script>

<style scoped>
.to-free { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; padding: 12px 16px; border-radius: 12px; background: #fff4e5; color: #6b4300; font-size: 14px; line-height: 1.4; }
.to-free button { min-height: 44px; padding: 0 16px; border: 1px solid currentColor; border-radius: 999px; background: #fff; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.view-switch { display: flex; gap: 6px; margin-bottom: 16px; }
.view-switch button {
  padding: 7px 16px; border: 1px solid var(--line); border-radius: 20px;
  background: #fff; color: var(--ink-3); font-family: inherit; font-size: 13px;
  font-weight: 600; cursor: pointer;
}
.view-switch button.on { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
</style>
