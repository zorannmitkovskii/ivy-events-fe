<template>
  <tr class="clickable-row" :class="{ 'row-declined': isDeclined, 'in-household': household }" @click="$emit('edit', guest)">
    <td>
      <div class="guest-name">
        {{ guest.name }}
        <span v-if="guest.isChild" class="child-badge" data-testid="child-badge">{{ t("guests.isChild") }}</span>
        <span v-if="isPrimary" class="child-badge" data-testid="primary-badge">{{ t("households.primary") }}</span>
      </div>
      <div class="guest-email">{{ guest.email }}</div>
      <ul v-if="guest.answers?.length" class="guest-answers" data-testid="guest-answers">
        <li v-for="given in guest.answers" :key="given.id">{{ given.question }} <b>{{ given.answer }}</b></li>
      </ul>
      <div v-if="lastSent" class="guest-sent" data-testid="guest-sent">{{ lastSent }}</div>
    </td>

    <td>
      <select
        class="status-select"
        :class="pillClass"
        :value="guest.status"
        @change="onChangeStatus($event.target.value)"
        @click.stop
      >
        <option value="confirmed">{{ t("guests.confirmed") }}</option>
        <option value="pending">{{ t("guests.pending") }}</option>
        <option value="declined">{{ t("guests.declined") }}</option>
      </select>
      <div v-if="guest.replySource && guest.status !== 'pending'" class="guest-sent" data-testid="reply-source">
        {{ t(`guests.replySource.${guest.replySource}`) }}
      </div>
    </td>

    <td>{{ plusLabel }}</td>

    <td>
      <select
        class="table-select"
        :value="tableSelectValue"
        :disabled="isDeclined"
        @change="onChangeTable($event.target.value)"
        @click.stop
      >
        <option value="unassigned">{{ t("guests.unassigned") }}</option>
        <option v-for="tb in tables" :key="tb.id" :value="tb.id">
          {{ tb.name }} ({{ tb.assigned }}/{{ tb.capacity }})
        </option>
      </select>
    </td>

    <td class="dietary-cell">{{ dietaryLabel }}</td>

    <td>
      <div class="actions">
        <button
          v-if="canSend && nextMessage"
          class="action-link"
          type="button"
          data-testid="guest-send"
          @click.stop="$emit('send', { guest, kind: nextMessage })"
        >{{ t(`guestLink.action.${nextMessage}`) }}</button>
        <span v-if="household && !isPrimary" class="via" data-testid="guest-via">
          {{ t("households.invitedVia", { name: household.primary.name }) }}
        </span>
        <button class="action-link" type="button" @click.stop="$emit('edit', guest)">{{ t("guests.edit") }}</button>
        <button class="action-link action-remove" type="button" @click.stop="$emit('remove', guest.id)">
          {{ t("guests.remove") }}
        </button>
      </div>
    </td>
  </tr>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { nextMessageFor } from "@/utils/guestReplies";
import { householdStatus } from "@/utils/guestGroups";

const { t, locale } = useI18n();

const props = defineProps({
  guest: { type: Object, required: true },
  /** The household this row stands in; see utils/guestGroups. */
  household: { type: Object, default: null },
  tables: { type: Array, default: () => [] },
  /** The last message of each kind this guest was sent. */
  sent: { type: Object, default: null },
  canSend: { type: Boolean, default: false }
});
const emit = defineEmits(["changeTable", "changeStatus", "remove", "edit", "send"]);

const isPrimary = computed(() => props.household?.primary.id === props.guest.id);

// One link covers a family, so only the primary's row offers it, by what the
// family as a whole has answered.
const nextMessage = computed(() => {
  if (!props.household) return nextMessageFor(props.guest, props.sent);
  return isPrimary.value ? nextMessageFor({ status: householdStatus(props.household) }, props.sent) : null;
});

const lastSent = computed(() => {
  const last = Object.values(props.sent || {}).sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1))[0];
  if (!last) return "";
  const date = new Date(last.sentAt).toLocaleDateString(locale.value === "en" ? "en-GB" : locale.value);
  return t(`guestLink.sentState.${last.kind}`, { date });
});

const isDeclined = computed(() => props.guest.status === "declined");

const pillClass = computed(() => {
  if (props.guest.status === "confirmed") return "pill-confirmed";
  if (props.guest.status === "pending") return "pill-pending";
  return "pill-declined";
});

const plusLabel = computed(() => {
  const p = Number(props.guest.plus || 0);
  return p > 0 ? `+${p}` : "+0";
});

const tableSelectValue = computed(() => props.guest.tableId || "unassigned");

const DIETARY_KEYS = {
  VEGETARIAN: "vegetarian",
  VEGAN: "vegan",
  GLUTEN_FREE: "glutenFree",
  FISH: "fish",
  CHICKEN: "chicken",
  OTHER: "other",
};

// In the page's language, with the guest's own words for "other". A code this
// list does not know (an older reply) shows as it was stored.
const dietaryLabel = computed(() => {
  const dietary = props.guest.dietary;
  if (!dietary) return "—";
  const key = DIETARY_KEYS[dietary.code];
  const label = key ? t(`guests.dietaryOptions.${key}`) : dietary.code;
  return dietary.description ? `${label} — ${dietary.description}` : label;
});

function onChangeTable(value) {
  emit("changeTable", { guestId: props.guest.id, tableId: value === "unassigned" ? null : value });
}

function onChangeStatus(value) {
  emit("changeStatus", { guestId: props.guest.id, status: value });
}
</script>

<style scoped>
.in-household td:first-child { padding-left: 34px; }
.via { font-size: 12px; color: var(--dash-light); }

.row-declined {
  opacity: 0.55;
}

.guest-name {
  font-weight: 600;
  font-size: 13.5px;
  color: var(--dash-ink);
}

/* A child at a glance: the form already knows, the list did not say. */
.child-badge {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  vertical-align: middle;
  color: var(--dash-sage);
  background: color-mix(in srgb, var(--dash-sage) 14%, transparent);
}

.guest-email {
  font-size: 12px;
  color: var(--dash-light);
  margin-top: 2px;
}

/* Status select */
.status-select {
  padding: 5px 12px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  border: none;
  outline: none;
  cursor: pointer;
  appearance: auto;
  letter-spacing: 0.02em;
}

.pill-confirmed {
  background: var(--dash-sage-ghost);
  color: var(--dash-sage);
}

.pill-pending {
  background: var(--dash-gold-pale);
  color: #8a6a30;
}

.pill-declined {
  background: var(--dash-blush-pale);
  color: #9a5e56;
}

/* Table select */
.table-select {
  padding: 7px 12px;
  border: 1.5px solid var(--dash-cream-border);
  border-radius: 9px;
  font-size: 12.5px;
  font-family: var(--font-ui);
  color: var(--dash-ink);
  background: var(--dash-cream);
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
  max-width: 170px;
}

.table-select:focus {
  border-color: var(--dash-sage-light);
  box-shadow: 0 0 0 3px rgba(90, 122, 82, 0.1);
  background: var(--dash-cream-card);
}

.table-select:disabled {
  background: var(--dash-cream);
  color: var(--dash-light);
  cursor: not-allowed;
}

.dietary-cell {
  font-size: 12px;
  color: var(--dash-light);
}

/* Text-only action buttons */
.actions {
  display: flex;
  gap: 12px;
}

.action-link {
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--dash-sage);
  transition: color 0.15s ease;
}

.action-link:hover {
  color: var(--dash-sage-dark);
}

.action-remove {
  color: var(--dash-blush);
}

.action-remove:hover {
  color: #9a5e56;
}

.clickable-row {
  cursor: pointer;
}
.guest-sent { font-size: 12px; color: var(--ink-2); }
.guest-answers { margin: 4px 0 0; padding: 0; list-style: none; font-size: 13px; color: var(--ink-2); }
</style>
