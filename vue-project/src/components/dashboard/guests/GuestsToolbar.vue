<template>
  <DashboardToolbar>
    <template v-if="hasGuests" #actions>
      <ButtonMain variant="main" @click="$emit('add')">{{ t("guests.addGuest") }}</ButtonMain>
      <ButtonMain v-if="canImport" variant="outline" data-testid="guests-import" @click="$emit('import')">
        {{ t("guests.importGuests") }}
      </ButtonMain>
      <ButtonMain v-if="canRemind" variant="outline" data-testid="guests-remind" @click="$emit('remind')">
        {{ t("guests.sendReminder") }}
      </ButtonMain>
      <ButtonMain variant="outline" :disabled="sending" data-testid="guests-send-seats" @click="$emit('sendSeats')">
        {{ sending ? t("overview.sending") : t("guests.sendSeats") }}
      </ButtonMain>
      <ButtonMain v-if="canExport && canExcel" variant="outline" data-testid="guests-excel" :disabled="exporting" @click="$emit('excel')">
        {{ t("guests.exportExcel") }}
      </ButtonMain>
      <ButtonMain v-if="canExport" variant="outline" data-testid="guests-export" :disabled="exporting" @click="$emit('export')">
        <i class="bi bi-file-earmark-pdf"></i>
        {{ exporting ? t("guests.exporting") : t("guests.export") }}
      </ButtonMain>
    </template>

    <template #filters>
      <input
        type="text"
        class="filter-input"
        :aria-label="t('guests.searchPlaceholder')"
        :placeholder="t('guests.searchPlaceholder')"
        :value="modelValue.q"
        @input="update('q', $event.target.value)"
      />

      <select class="filter-select" :aria-label="t('guests.thRsvp')" :value="modelValue.rsvp" @change="update('rsvp', $event.target.value)">
        <option value="all">{{ t("guests.allRsvp") }}</option>
        <option value="confirmed">{{ t("guests.confirmed") }}</option>
        <option value="pending">{{ t("guests.pending") }}</option>
        <option value="declined">{{ t("guests.declined") }}</option>
      </select>

      <select class="filter-select" :aria-label="t('guests.thTable')" :value="modelValue.table" @change="update('table', $event.target.value)">
        <option value="all">{{ t("guests.allTables") }}</option>
        <option value="unassigned">{{ t("guests.unassigned") }}</option>
        <option v-for="tbl in tableOptions" :key="tbl.id" :value="tbl.id">
          {{ tbl.name }} ({{ tbl.assigned }}/{{ tbl.capacity }})
        </option>
      </select>
    </template>
  </DashboardToolbar>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DashboardToolbar from "@/components/dashboard/DashboardToolbar.vue";

const { t } = useI18n();

const props = defineProps({
  modelValue: { type: Object, required: true },
  tables: { type: Array, default: () => [] },
  sending: { type: Boolean, default: false },
  exporting: { type: Boolean, default: false },
  /** The spreadsheet, for an agency's own events (AG-28). */
  canExcel: { type: Boolean, default: false },
  hasGuests: { type: Boolean, default: false },
  /** There is an event to import into; the demo list has none. */
  canImport: { type: Boolean, default: false },
  /** Taking the list away as a file is a right of its own (AG-52). */
  canExport: { type: Boolean, default: true },
  /** Reminding sends the invitation's link; without an invitation there is none (AG-08). */
  canRemind: { type: Boolean, default: true }
});
const emit = defineEmits(["update:modelValue", "add", "import", "remind", "sendSeats", "export", "excel"]);

const tableOptions = computed(() => props.tables || []);

function update(key, value) {
  emit("update:modelValue", { ...props.modelValue, [key]: value });
}
</script>
