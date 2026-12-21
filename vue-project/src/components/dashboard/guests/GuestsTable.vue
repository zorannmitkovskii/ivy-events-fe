<template>
  <DashboardTable>
    <template #head>
      <th>{{ t("guests.thGuestName") }}</th>
      <th>{{ t("guests.thRsvp") }}</th>
      <th>{{ t("guests.thPlus") }}</th>
      <th>{{ t("guests.thTable") }}</th>
      <th>{{ t("guests.thDietary") }}</th>
      <th>{{ t("guests.thActions") }}</th>
    </template>

    <template #body>
      <template v-for="entry in entries" :key="entry.key">
        <HouseholdRow
          v-if="entry.household"
          :household="entry.household"
          :open="isOpen(entry.household)"
          :locked="filtered"
          @toggle="toggle(entry.household.key)"
          @edit="$emit('edit', $event)"
          @remove="$emit('removeHousehold', $event)"
        />
        <template v-if="entry.guest || isOpen(entry.household)">
          <GuestsTableRow
            v-for="g in entry.guest ? [entry.guest] : entry.household.members"
            :key="g.id"
            :guest="g"
            :household="entry.household"
            :tables="tables"
            :sent="sent[g.id]"
            :can-send="canSend"
            @changeTable="$emit('changeTable', $event)"
            @changeStatus="$emit('changeStatus', $event)"
            @remove="$emit('remove', $event)"
            @edit="$emit('edit', $event)"
            @send="$emit('send', $event)"
          />
        </template>
      </template>
    </template>

    <template v-if="totals" #footer>
      <span class="stat"><strong>{{ totals.total }} {{ t("guests.thPlus").toLowerCase() }}</strong></span>
      <span class="stat stat-confirmed">{{ totals.confirmed }} {{ t("guests.confirmed").toLowerCase() }}</span>
      <span class="stat stat-pending">{{ totals.pending }} {{ t("guests.pending").toLowerCase() }}</span>
      <span class="stat stat-declined">{{ totals.declined }} {{ t("guests.declined").toLowerCase() }}</span>
    </template>
  </DashboardTable>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import DashboardTable from "@/components/dashboard/DashboardTable.vue";
import GuestsTableRow from "./GuestsTableRow.vue";
import HouseholdRow from "./HouseholdRow.vue";
import { groupGuests } from "@/utils/guestGroups";

const { t } = useI18n();

const props = defineProps({
  rows: { type: Array, default: () => [] },
  /** The whole list, for each household's own numbers. */
  allRows: { type: Array, default: null },
  /** Rows are only those a filter let through. */
  filtered: { type: Boolean, default: false },
  tables: { type: Array, default: () => [] },
  totals: { type: Object, default: null },
  /** What each guest was sent, by guest id. */
  sent: { type: Object, default: () => ({}) },
  /** The invitation is published, so there is a link to send. */
  canSend: { type: Boolean, default: false }
});
defineEmits(["changeTable", "changeStatus", "remove", "edit", "send", "removeHousehold"]);

const entries = computed(() => groupGuests(props.rows, props.allRows ?? props.rows));

const closed = ref(new Set());
const isOpen = (household) => props.filtered || !closed.value.has(household.key);

function toggle(key) {
  const next = new Set(closed.value);
  if (!next.delete(key)) next.add(key);
  closed.value = next;
}
</script>

<style scoped>
.stat strong {
  color: var(--dash-ink);
}

.stat-confirmed {
  color: var(--dash-sage);
  font-weight: 600;
}

.stat-pending {
  color: var(--dash-gold);
  font-weight: 600;
}

.stat-declined {
  color: var(--dash-blush);
  font-weight: 600;
}
</style>
