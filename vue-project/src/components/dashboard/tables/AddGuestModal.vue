<template>
  <BaseModal :open="open" :title="title" @close="emit('close')">
    <form class="form" @submit.prevent="submit">
      <!-- A saved household stays one; its row has the way to take it apart. -->
      <div v-if="!savedHousehold" class="kinds" role="radiogroup" :aria-label="t('households.kind')">
        <label v-for="option in KINDS" :key="option" class="kind" :class="{ on: kind === option }">
          <input v-model="kind" type="radio" name="guest-kind" :value="option" :data-testid="`guest-kind-${option}`" />
          {{ t(`households.kinds.${option}`) }}
        </label>
      </div>

      <HouseholdFields v-if="kind === 'household'" v-model="household" :errors="householdProblems" />
      <template v-else>
      <div class="field">
        <label>{{ t("tables.form.name") }} *</label>
        <input
          class="input"
          v-model="name"
          :placeholder="t('tables.form.namePh')"
        />
        <div v-if="errors.name" class="err" role="alert">{{ errors.name }}</div>
      </div>

      <div class="two">
        <div class="field">
          <label>{{ t("tables.form.phone") }}</label>
          <input
            class="input"
            v-model="phone"
            :placeholder="t('tables.form.phonePh')"
          />
        </div>

        <div class="field">
          <label>{{ t("tables.form.email") }}</label>
          <input
            class="input"
            type="email"
            v-model="email"
            :placeholder="t('tables.form.emailPh')"
            :aria-invalid="!!errors.email"
          />
          <div v-if="errors.email" class="err" role="alert">{{ errors.email }}</div>
        </div>
      </div>

      <div class="two">
        <div class="field">
          <label>{{ t("guests.dietary") }}</label>
          <select class="select" v-model="dietaryValue">
            <option value="">{{ t("guests.dietaryUnknown") }}</option>
            <option v-for="code in DIETARY_CODES" :key="code" :value="code">{{ dietaryLabel(t, code) }}</option>
          </select>
        </div>

        <div class="field">
          <label>{{ t("tables.form.status") }}</label>
          <select class="select" v-model="status">
            <option value="PENDING">{{ t("guests.pending") }}</option>
            <option value="CONFIRMED">{{ t("guests.confirmed") }}</option>
            <option value="DECLINED">{{ t("guests.declined") }}</option>
          </select>
        </div>
      </div>

      <div v-if="dietaryValue === 'OTHER'" class="field">
        <label>{{ t("guests.dietaryDescription") }}</label>
        <input
          class="input"
          v-model="dietaryDescription"
          :placeholder="t('guests.dietaryDescriptionPh')"
        />
      </div>

      <div class="field">
        <label :for="`${companionsId}-allergies`">{{ t("guests.allergies") }}</label>
        <input :id="`${companionsId}-allergies`" v-model="allergies" class="input" maxlength="500" :placeholder="t('guests.allergiesPh')" data-testid="guest-allergies" />
      </div>

      <div class="field">
        <label :for="companionsId">{{ t("guests.companions") }}</label>
        <input
          :id="companionsId"
          v-model.number="companions"
          class="input"
          type="number"
          inputmode="numeric"
          min="0"
          :max="MAX_COMPANIONS"
          :aria-describedby="`${companionsId}-hint`"
          :aria-invalid="!!errors.companions"
          data-testid="guest-companions"
        />
        <div :id="`${companionsId}-hint`" :class="errors.companions ? 'err' : 'hint'" :role="errors.companions ? 'alert' : undefined">
          {{ errors.companions || t("guests.companionsHint") }}
        </div>
      </div>

      <div class="field checkbox-field">
        <label class="checkbox-label">
          <input type="checkbox" v-model="isChild" />
          {{ t("guests.isChild") }}
        </label>
      </div>

      <div class="field">
        <label :for="noteId">{{ t("guests.note") }}</label>
        <textarea
          :id="noteId"
          class="input textarea"
          v-model="note"
          :placeholder="t('guests.notePh')"
          rows="2"
        />
      </div>
        <GuestAnswerHistory v-if="open && isEdit" :guest-id="String(guest.id)" />
      </template>
      <!-- A save the server refused stays visible here, beside the fields. -->
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </form>

    <template #footer>
      <ButtonMain variant="outline" type="button" @click="emit('close')">
        {{ t("common.cancel") }}
      </ButtonMain>

      <ButtonMain variant="main" type="button" @click="submit">
        {{ isEdit ? t("common.save") : t("common.save") }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import { ref, watch, computed, useId } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import GuestAnswerHistory from "@/components/dashboard/guests/GuestAnswerHistory.vue";
import HouseholdFields from "@/components/dashboard/guests/HouseholdFields.vue";
import { partySize } from "@/utils/partySize";
import { dietaryLabel } from "@/utils/dietary";
import { DIETARY_CODES, emptyHousehold, householdBody, householdErrors, householdFrom, newMember } from "@/utils/householdForm";

const { t } = useI18n();

const props = defineProps({
  open: { type: Boolean, default: false },
  guest: { type: Object, default: null },
  /** Everybody in the household being edited; null for an individual. */
  members: { type: Array, default: null },
  /** Why the last save failed, from the page that sent it. */
  error: { type: String, default: "" }
});

const emit = defineEmits(["close", "submit", "submitHousehold"]);

const KINDS = ["individual", "household"];

const isEdit = computed(() => !!props.guest);
const savedHousehold = computed(() => !!props.members?.length);
const title = computed(() => {
  if (savedHousehold.value) return t("households.edit");
  return isEdit.value ? t("guests.editGuest") : t("tables.addGuest");
});

const kind = ref("individual");
const household = ref(emptyHousehold());
const householdProblems = ref({});

const name = ref("");
const phone = ref("");
const email = ref("");
const status = ref("PENDING");
const dietaryValue = ref("");
const dietaryDescription = ref("");
const allergies = ref("");
const isChild = ref(false);
const note = ref("");
const noteId = useId();
/** How many come with the guest, the guest not counted. */
const companions = ref(0);
const companionsId = useId();
const MAX_COMPANIONS = 50;
let companionsBefore = 0;

const errors = ref({ name: "", email: "" });

// The server answers "VEGAN"; an RSVP reply stores "vegan". The select's
// values are the upper-case codes.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

watch(
  () => props.open,
  (v) => {
    if (v) {
      if (props.guest) {
        // Edit mode: prefill from guest (raw DTO stored on _raw or flat props)
        const raw = props.guest._raw || props.guest;
        name.value = raw.name || "";
        phone.value = raw.phoneNumber || raw.phone || "";
        email.value = raw.email || "";
        status.value = (raw.inviteStatus || raw.status || "PENDING").toUpperCase();
        note.value = raw.note || "";
        isChild.value = !!raw.isChild;
        companions.value = Math.max(0, partySize(raw) - 1);
        allergies.value = raw.allergies || "";
        const dp = raw.dietaryPreferences;
        const code = String(dp?.name || dp?.value || "").toUpperCase();
        if (DIETARY_CODES.includes(code)) {
          dietaryValue.value = code;
          dietaryDescription.value = dp.description || "";
        } else {
          dietaryValue.value = "";
          dietaryDescription.value = "";
        }
      } else {
        // Create mode: reset
        name.value = "";
        phone.value = "";
        email.value = "";
        status.value = "PENDING";
        dietaryValue.value = "";
        dietaryDescription.value = "";
        allergies.value = "";
        isChild.value = false;
        companions.value = 0;
        note.value = "";
      }
      companionsBefore = companions.value;
      errors.value = { name: "", email: "" };
      householdProblems.value = {};
      household.value = savedHousehold.value ? householdFrom(props.members) : emptyHousehold();
      kind.value = savedHousehold.value ? "household" : "individual";
    }
  }
);

// Whoever is typed in, or being edited, becomes the household's first member.
watch(kind, (now) => {
  if (now !== "household" || savedHousehold.value) return;
  household.value = {
    ...household.value,
    members: [newMember({
      id: props.guest?.id ?? null,
      name: name.value,
      phone: phone.value,
      email: email.value,
      note: note.value,
      child: isChild.value,
      dietary: dietaryValue.value,
      dietaryNote: dietaryDescription.value,
      primary: true
    }), ...household.value.members.filter((m) => !m.primary)]
  };
});

function validate() {
  errors.value.name = name.value.trim() ? "" : t("tables.errors.nameRequired");
  const address = email.value.trim();
  errors.value.email = !address || EMAIL.test(address) ? "" : t("guests.emailInvalid");
  const many = companions.value === "" ? 0 : companions.value;
  errors.value.companions = many === companionsBefore || (Number.isInteger(many) && many >= 0 && many <= MAX_COMPANIONS)
    ? "" : t("guests.companionsInvalid", { n: MAX_COMPANIONS });
  return !errors.value.name && !errors.value.email && !errors.value.companions;
}

function submitHousehold() {
  householdProblems.value = householdErrors(household.value);
  if (Object.keys(householdProblems.value).length) return;
  emit("submitHousehold", {
    key: savedHousehold.value ? props.members[0].householdKey : null,
    body: householdBody(household.value)
  });
}

function submit() {
  if (kind.value === "household") return submitHousehold();
  if (!validate()) return;

  // The form's own shape; guests.service turns it into what the server reads.
  const payload = {
    name: name.value.trim(),
    phone: phone.value.trim() || null,
    email: email.value.trim() || null,
    inviteStatus: status.value,
    isChild: isChild.value,
    note: note.value.trim() || null,
    allergies: allergies.value.trim() || null,
    dietary: dietaryValue.value
      ? { name: dietaryValue.value, description: dietaryValue.value === "OTHER" ? dietaryDescription.value.trim() || null : null }
      : null
  };

  const many = companions.value || 0;
  if (!isEdit.value || many !== companionsBefore) payload.companions = many;

  if (isEdit.value) {
    emit("submit", { id: props.guest.id, ...payload });
  } else {
    emit("submit", payload);
  }
}
</script>

<style scoped>
.form { display: grid; gap: 16px; }

.kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.kind {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  border: 2px solid var(--neutral-300);
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--brand-main);
  cursor: pointer;
}
.kind.on { border-color: var(--brand-gold); }
.kind input { accent-color: var(--brand-gold); }

.field label {
  font-size: 13px;
  font-weight: 600;
  color: var(--brand-main);
  display: block;
  margin-bottom: 6px;
}

.input, .select {
  width: 100%;
  border: 2px solid var(--neutral-300);
  background: var(--bg-main);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  color: var(--brand-main);
  outline: none;
  transition: border-color 0.2s ease;
}
.input:focus, .select:focus {
  border-color: var(--brand-gold);
}

.textarea {
  resize: vertical;
  font-family: inherit;
}

.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

@media (max-width: 600px) {
  .two { grid-template-columns: 1fr; }
}

.checkbox-field {
  margin-top: -4px;
}

.checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  color: var(--brand-main);
}

.checkbox-label input[type="checkbox"] {
  width: 16px;
  height: 16px;
  accent-color: var(--brand-gold);
  cursor: pointer;
}

.err {
  margin-top: 6px;
  font-size: 12px;
  color: var(--error);
  font-weight: 600;
}
.hint { font-size: 13px; color: var(--ink-3); }
</style>
