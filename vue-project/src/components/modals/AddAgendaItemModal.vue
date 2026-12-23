<template>
  <BaseModal :open="open" :title="isEdit && !isNew ? t('agenda.editDialog.title') : t('agenda.addDialog.title')" :sub-modal="subModal" @close="emit('close')">
    <form class="form" @submit.prevent="submit">
      <div class="field">
        <label :for="ids.type">{{ t("agenda.form.type") }} *</label>
        <select :id="ids.type" class="input" v-model="draft.type" :aria-invalid="errors.type ? 'true' : undefined" :aria-describedby="errors.type ? ids.typeError + ' ' + ids.guide : ids.guide">
          <option v-for="val in availableTypes" :key="val" :value="val">
            {{ t(`agenda.types.${val}`) }}
          </option>
        </select>
        <div v-if="errors.type" :id="ids.typeError" class="err">{{ errors.type }}</div>
      </div>

      <div class="field">
        <label :id="ids.timeLabel">{{ t("agenda.form.startTime") }} *</label>
        <div class="time-selects" role="group" :aria-labelledby="ids.timeLabel" :aria-describedby="errors.time ? ids.timeError + ' ' + ids.guide : ids.guide">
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
        <div v-if="errors.time" :id="ids.timeError" class="err">{{ errors.time }}</div>
      </div>

      <!-- INV-401: optional section, what guests see, an example (static text). -->
      <FieldGuide
        :id="ids.guide"
        section
        :guests="t('editSection.guide.programme.guests')"
        :example="t('editSection.guide.programme.example')"
      />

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
import { AgendaType } from "@/enums/AgendaType";
import FieldGuide from "@/components/invitations/shared/FieldGuide.vue";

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

const availableTypes = computed(() => {
  const usedTypes = props.items
    .filter((i) => !isEdit.value || i.id !== props.item?.id)
    .map((i) => i.type || i.agendaType);
  return Object.values(AgendaType).filter((t) => !usedTypes.includes(t));
});

const emit = defineEmits(["close", "submit", "delete", "change"]);

const uid = useId();
const ids = { type: `${uid}-type`, typeError: `${uid}-type-error`, timeLabel: `${uid}-time`, timeError: `${uid}-time-error`, guide: `${uid}-guide` };

const isEdit = computed(() => !!props.item?.id);

const draft = reactive({
  type: AgendaType.CEREMONY,
  hour: "00",
  minute: "00",
});

const errors = reactive({ type: "", time: "" });
const validationError = ref("");

watch(
  () => props.open,
  (v) => {
    if (!v) return;

    validationError.value = "";
    errors.type = "";
    errors.time = "";

    if (props.item) {
      draft.type = props.item.type ?? AgendaType.CEREMONY;

      if (props.item.time) {
        const [sh, sm] = props.item.time.split(":");
        draft.hour = (sh ?? "00").padStart(2, "0");
        draft.minute = (sm ?? "00").padStart(2, "0");
      } else if (props.item.startTime) {
        const [sh, sm] = props.item.startTime.split(":");
        draft.hour = (sh ?? "00").padStart(2, "0");
        draft.minute = (sm ?? "00").padStart(2, "0");
      } else {
        const { hour, minute } = splitDateTime(props.item.dateTime);
        draft.hour = hour;
        draft.minute = minute;
      }
    } else {
      draft.type = availableTypes.value[0] ?? AgendaType.CEREMONY;
      draft.hour = "00";
      draft.minute = "00";
    }
  },
  { immediate: true }
);

/**
 * Split an ISO / OffsetDateTime string into hour, minute.
 * Parses the string directly to avoid timezone conversion.
 */
function splitDateTime(iso) {
  if (!iso) return { hour: "00", minute: "00" };
  const match = String(iso).match(/T(\d{2}):(\d{2})/);
  if (match) return { hour: match[1], minute: match[2] };
  return { hour: "00", minute: "00" };
}

function validate() {
  validationError.value = "";
  errors.type = draft.type ? "" : t("agenda.errors.typeRequired");
  errors.time = "";

  return !(errors.type || errors.time);
}

function buildPayload() {
  const payload = {
    type: draft.type,
    time: `${draft.hour}:${draft.minute}`,
  };

  if (isEdit.value) {
    payload.id = props.item.id;
  }
  return payload;
}

function submit() {
  if (!validate()) return;
  emit("submit", buildPayload());
}

function emitChange() {
  emit("change", buildPayload());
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
