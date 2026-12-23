<template>
  <BaseModal :open="open" :title="isEdit && !isNew ? t('eventDetail.editTitle') : t('eventDetail.addTitle')" :sub-modal="subModal" @close="emit('close')">
    <form class="form" @submit.prevent="submit">
      <div class="two">
        <div class="field">
          <label :for="ids.type">{{ t("eventDetail.form.type") }} *</label>
          <select :id="ids.type" class="input" v-model="draft.type" :aria-invalid="errors.type ? 'true' : undefined" :aria-describedby="errors.type ? ids.typeError : undefined">
            <option v-for="val in availableTypes" :key="val" :value="val">
              {{ t(`detailTypes.${val}`) }}
            </option>
          </select>
          <div v-if="errors.type" :id="ids.typeError" class="err">{{ errors.type }}</div>
        </div>
        <div class="field">
          <label :for="ids.date">{{ t("eventDetail.form.eventDate") }}</label>
          <DateInput :input-id="ids.date" input-class="input" v-model="draft.eventDate" />
        </div>
      </div>

      <div class="field">
        <label :id="ids.time">{{ t("eventDetail.form.time") }}</label>
        <div class="time-selects" role="group" :aria-labelledby="ids.time">
          <select class="input" v-model="draft.hour" :aria-label="t('editSection.a11y.hours')">
            <option v-for="h in 24" :key="h-1" :value="String(h-1).padStart(2,'0')">
              {{ String(h-1).padStart(2,'0') }}
            </option>
          </select>
          <span class="time-sep">:</span>
          <select class="input" v-model="draft.minute" :aria-label="t('editSection.a11y.minutes')">
            <option v-for="m in [0,5,10,15,20,25,30,35,40,45,50,55]" :key="m" :value="String(m).padStart(2,'0')">
              {{ String(m).padStart(2,'0') }}
            </option>
          </select>
        </div>
      </div>

      <AuthLocationInput
        v-model="draft.location"
        :label="t('eventDetail.form.location')"
        :placeholder="t('eventDetail.form.locationPh')"
        :types="[]"
        :pickOnMapLabel="t('common.pickOnMap')"
        :cancelLabel="t('common.cancel')"
        :useThisLocationLabel="t('common.useThisLocation')"
        :searchPlaceholder="t('common.searchPlaces')"
        :locatingLabel="t('common.locateMe')"
        :locatingLabelLoading="t('common.locating')"
        :selectedLabel="t('common.selected')"
        :loadingAddressLabel="t('common.loadingAddress')"
      >
        <template #icon>📍</template>
      </AuthLocationInput>

      <div v-if="validationError" class="err-box" role="alert">{{ validationError }}</div>
    </form>

    <template v-if="!autosave || isEdit" #footer>
      <ButtonMain v-if="isEdit" variant="danger" type="button" @click="emit('delete', item.id)">
        {{ t("common.delete") }}
      </ButtonMain>

      <!-- TD-06 §4: in the editor the fields save by themselves — no Save. -->
      <div v-if="!autosave" class="footer-right">
        <ButtonMain variant="outline" type="button" @click="emit('close')">
          {{ t("common.cancel") }}
        </ButtonMain>
        <ButtonMain variant="main" type="button" @click="submit">
          {{ isEdit ? t("common.save") : t("agenda.addDialog.create") }}
        </ButtonMain>
      </div>
    </template>
  </BaseModal>
</template>

<script setup>
import { reactive, ref, watch, computed, useId, onMounted, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DateInput from "@/components/generic/DateInput.vue";
import AuthLocationInput from "@/components/auth/AuthLocationInput.vue";
import { EventDetailType } from "@/enums/EventDetailType";

const { t } = useI18n();

const props = defineProps({
  open: { type: Boolean, default: false },
  item: { type: Object, default: null },
  items: { type: Array, default: () => [] },
  subModal: { type: Boolean, default: false },
  // TD-06 §4: the editor's entry — every change is emitted ("change") and
  // saved by the editor; no Save / Create / Cancel buttons.
  autosave: { type: Boolean, default: false },
  // The entry was just made by "Add" (its title says so).
  isNew: { type: Boolean, default: false },
});

const availableTypes = computed(() => Object.values(EventDetailType));

const emit = defineEmits(["close", "submit", "delete", "change"]);

const isEdit = computed(() => !!props.item?.id);

const draft = reactive({
  type: EventDetailType.CHURCH,
  eventDate: "",
  hour: "00",
  minute: "00",
  location: { name: "", address: "", lat: null, lng: null, placeId: null },
});

const errors = reactive({ type: "" });
const validationError = ref("");
// INV-503: labels and errors tied to their fields.
const uid = useId();
const ids = { type: `${uid}-type`, typeError: `${uid}-type-error`, date: `${uid}-date`, time: `${uid}-time` };

watch(
  () => props.open,
  (v) => {
    if (!v) return;

    validationError.value = "";
    errors.type = "";

    if (props.item) {
      draft.type = props.item.type ?? EventDetailType.CHURCH;
      draft.eventDate = props.item.eventDate ?? "";

      if (props.item.time) {
        const [sh, sm] = props.item.time.split(":");
        draft.hour = (sh ?? "00").padStart(2, "0");
        draft.minute = (sm ?? "00").padStart(2, "0");
      } else {
        draft.hour = "00";
        draft.minute = "00";
      }

      const loc = props.item.location ?? {};
      draft.location = {
        name: loc.name ?? "",
        address: loc.addressLine ?? "",
        lat: loc.latitude ?? null,
        lng: loc.longitude ?? null,
        placeId: loc.placeId ?? null,
      };
    } else {
      draft.type = availableTypes.value[0] ?? EventDetailType.CHURCH;
      draft.eventDate = "";
      draft.hour = "00";
      draft.minute = "00";
      draft.location = { name: "", address: "", lat: null, lng: null, placeId: null };
    }
  },
  { immediate: true }
);

function validate() {
  validationError.value = "";
  errors.type = draft.type ? "" : t("eventDetail.errors.typeRequired");
  return !errors.type;
}

function submit() {
  if (!validate()) return;
  emit("submit", buildPayload());
}

function emitChange() {
  emit("change", buildPayload());
}

function buildPayload() {
  const loc = draft.location || {};
  const hasLocation = loc.name || loc.address || loc.lat != null;

  const payload = {
    type: draft.type,
    eventDate: draft.eventDate || null,
    time: `${draft.hour}:${draft.minute}`,
    location: hasLocation
      ? {
          name: loc.name || null,
          type: "VENUE",
          addressLine: loc.address || null,
          latitude: loc.lat,
          longitude: loc.lng,
          isActive: true,
        }
      : null,
  };

  if (isEdit.value) {
    payload.id = props.item.id;
  }
  return payload;
}

/* ---- TD-06 §4: the editor's entry saves by itself ------------------- */
// Every change of a field is emitted; what the fields were set to when the
// entry opened (or a field normalising its value on mount) is not a change.
let changesCount = false;
onMounted(() => nextTick(() => nextTick(() => { changesCount = true; })));
watch(draft, () => {
  if (props.autosave && changesCount) emitChange();
}, { deep: true });

</script>

<style scoped>
.form {
  display: grid;
  gap: 14px;
}

.field label {
  font-size: 12px;
  font-weight: 700;
  color: var(--neutral-500);
  display: block;
  margin-bottom: 6px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.input {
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

.input:focus {
  border-color: var(--brand-gold);
}

.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.time-selects {
  display: flex;
  align-items: center;
  gap: 6px;
}

.time-selects .input {
  flex: 1;
  text-align: center;
}

.time-sep {
  font-weight: 700;
  font-size: 16px;
  color: var(--neutral-500);
}

.err {
  margin-top: 6px;
  font-size: 12px;
  color: var(--error);
  font-weight: 600;
}

.err-box {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #ffd2d2;
  background: #fff5f5;
  color: #b00020;
  font-weight: 600;
  font-size: 13px;
}

.footer-right {
  display: flex;
  gap: 10px;
  margin-left: auto;
}

@media (max-width: 600px) {
  .two {
    grid-template-columns: 1fr;
  }
}

/* INV-503 */
.input:focus-visible,
.image-upload-area:focus-visible,
.image-action-btn:focus-visible,
.toggle-row:focus-visible {
  outline: 3px solid var(--moss, #5e7f58);
  outline-offset: 2px;
}
</style>
