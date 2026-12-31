<template>
  <BaseModal :open="open" title="" :sub-modal="subModal" @close="emit('close')">
    <form class="form" @submit.prevent="submit">
      <div class="field" v-if="fieldConfig.type?.show">
        <label :for="ids.type">{{ t("ourStory.form.type") }} {{ fieldConfig.type.required ? '*' : '' }}</label>
        <select :id="ids.type" class="input" v-model="draft.type" :aria-invalid="errors.type ? 'true' : undefined" :aria-describedby="errors.type ? ids.typeError : undefined">
          <option v-for="val in availableTypes" :key="val" :value="val">
            {{ t(`storyTypes.${val}`) }}
          </option>
        </select>
        <div v-if="errors.type" :id="ids.typeError" class="err">{{ errors.type }}</div>
      </div>

      <div class="field">
        <button type="button" role="switch" class="toggle-row" :aria-checked="draft.showTitle ? 'true' : 'false'" @click="draft.showTitle = !draft.showTitle">
          <span class="toggle-switch" :class="{ on: draft.showTitle }" aria-hidden="true">
            <span class="toggle-knob" />
          </span>
          <span class="toggle-label">{{ t("ourStory.form.showTitle") }}</span>
        </button>
      </div>

      <div class="field" v-if="fieldConfig.date?.show">
        <label :for="ids.date">{{ t("ourStory.form.date") }} {{ fieldConfig.date.required ? '*' : '' }}</label>
        <DateInput :input-id="ids.date" :invalid="!!errors.storyDate" :described-by="errors.storyDate ? ids.dateError : ''" input-class="input" v-model="draft.storyDate" />
        <div v-if="errors.storyDate" :id="ids.dateError" class="err">{{ errors.storyDate }}</div>
      </div>

      <div class="field">
        <p :id="ids.image" class="field-label-text">{{ t("ourStory.form.imageUrl") }}</p>
        <input ref="fileInput" type="file" accept="image/*" class="hidden-file" @change="onFileSelected" />

        <div v-if="imagePreviewUrl" class="image-preview-wrap">
          <img :src="imagePreviewUrl" alt="Story image" class="image-preview" />
          <div class="image-preview-actions">
            <button type="button" class="image-action-btn" :aria-describedby="ids.image" @click="fileInput?.click()">
              {{ t('ourStory.form.changeImage') }}
            </button>
            <button type="button" class="image-action-btn image-action-btn--remove" @click="removeImage">
              {{ t('common.delete') }}
            </button>
          </div>
        </div>

        <button v-else type="button" class="image-upload-area" :aria-describedby="ids.image" @click="fileInput?.click()">
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
          <span class="upload-text">{{ t("ourStory.form.clickToUpload") }}</span>
        </button>
      </div>

      <div class="field" v-if="fieldConfig.description?.show">
        <label :for="ids.desc">{{ t(fieldConfig.description.label || "ourStory.form.description") }} {{ fieldConfig.description.required ? '*' : '' }}</label>
        <textarea
          :id="ids.desc"
          :aria-describedby="errors.description ? ids.descError + ' ' + ids.guide : ids.guide"
          :aria-invalid="errors.description ? 'true' : undefined"
          class="input textarea"
          v-model="draft.description"
          :placeholder="t('ourStory.addDialog.descriptionPh')"
          rows="3"
        />
        <div v-if="errors.description" :id="ids.descError" class="err">{{ errors.description }}</div>
        <!-- INV-401: required or not, what guests see, an example (static text). -->
        <FieldGuide
          :id="ids.guide"
          :required="!!fieldConfig.description.required"
          :guests="t('editSection.guide.story.guests')"
          :example="t('editSection.guide.story.example')"
        />
      </div>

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
          {{ isEdit ? t("common.save") : t("ourStory.addDialog.create") }}
        </ButtonMain>
      </div>
    </template>
  </BaseModal>
</template>

<script setup>
import { reactive, ref, watch, computed, onBeforeUnmount, useId, onMounted, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DateInput from "@/components/generic/DateInput.vue";
import { StoryType } from "@/enums/StoryType";
import FieldGuide from "@/components/invitations/shared/FieldGuide.vue";
import { onboardingStore } from "@/store/onboarding.store.js";
import { OUR_STORY_FIELD_CONFIG, DEFAULT_FIELD_CONFIG } from "@/config/ourStoryFieldConfig.js";

const { t, locale } = useI18n();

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
  // Which story fields show (null: by the chosen design, as before).
  fieldConfig: { type: Object, default: null },
});

const emit = defineEmits(["close", "submit", "delete", "change"]);

const uid = useId();
const ids = {
  desc: `${uid}-desc`, descError: `${uid}-desc-error`, guide: `${uid}-guide`,
  type: `${uid}-type`, typeError: `${uid}-type-error`, date: `${uid}-date`, dateError: `${uid}-date-error`, image: `${uid}-image`,
};

const isEdit = computed(() => !!props.item?.id);

// The editor passes the design's own (useInvitationEditor.storyFieldConfig).
const fieldConfig = computed(() =>
  props.fieldConfig || OUR_STORY_FIELD_CONFIG[onboardingStore.invitationName] || DEFAULT_FIELD_CONFIG
);

const availableTypes = computed(() => {
  const usedTypes = props.items
    .filter((i) => !isEdit.value || i.id !== props.item?.id)
    .map((i) => i.type);
  return Object.values(StoryType).filter((t) => !usedTypes.includes(t));
});

const draft = reactive({
  type: StoryType.HOW_WE_MET,
  description: "",
  storyDate: "",
  showTitle: true,
});

const errors = reactive({ type: "", description: "", storyDate: "" });
const validationError = ref("");

/* ---- image (local preview, file sent on submit) ---- */
const imagePreviewUrl = ref("");
const selectedFile = ref(null);
const fileInput = ref(null);
let objectUrl = null;

function revokeObjectUrl() {
  if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
}

onBeforeUnmount(revokeObjectUrl);

function onFileSelected(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  revokeObjectUrl();
  objectUrl = URL.createObjectURL(file);
  imagePreviewUrl.value = objectUrl;
  selectedFile.value = file;
  if (fileInput.value) fileInput.value.value = "";
}

function removeImage() {
  revokeObjectUrl();
  imagePreviewUrl.value = "";
  selectedFile.value = null;
}

watch(
  () => props.open,
  (v) => {
    if (!v) return;

    validationError.value = "";
    errors.type = "";
    errors.description = "";
    errors.storyDate = "";

    revokeObjectUrl();
    selectedFile.value = null;

    if (props.item) {
      draft.type = props.item.type ?? StoryType.HOW_WE_MET;
      draft.description = props.item.description ?? "";
      draft.storyDate = props.item.storyDate ?? props.item.date ?? "";
      draft.showTitle = props.item.showTitle !== false;
      imagePreviewUrl.value = props.item.imageUrl ?? "";
    } else {
      draft.type = availableTypes.value[0] ?? StoryType.HOW_WE_MET;
      draft.description = "";
      draft.storyDate = "";
      draft.showTitle = true;
      imagePreviewUrl.value = "";
    }
  },
  { immediate: true }
);

function validate() {
  validationError.value = "";
  const cfg = fieldConfig.value;

  errors.type = (cfg.type?.show && cfg.type?.required && !draft.type)
    ? t("ourStory.errors.typeRequired") : "";

  errors.description = (cfg.description?.show && cfg.description?.required && !draft.description.trim())
    ? t("ourStory.errors.descriptionRequired") : "";

  errors.storyDate = (cfg.date?.show && cfg.date?.required && !draft.storyDate)
    ? t("ourStory.errors.dateRequired") : "";

  return !(errors.type || errors.description || errors.storyDate);
}

function submit() {
  if (!validate()) return;
  emit("submit", buildPayload(), selectedFile.value || null);
}

function emitChange() {
  emit("change", buildPayload(), selectedFile.value || null);
}

function buildPayload() {
  const cfg = fieldConfig.value;
  const lang = locale.value || "mk";
  const payload = {};

  if (cfg.type?.show) payload.type = draft.type;
  payload.showTitle = draft.showTitle;
  if (cfg.description?.show) {
    const desc = draft.description.trim() || null;
    payload.description = desc;
    if (desc) payload.descriptionI18n = { [lang]: desc };
  }
  if (cfg.date?.show) payload.storyDate = draft.storyDate || null;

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
// A photo picked or removed is a change too.
watch([selectedFile, imagePreviewUrl], () => {
  if (props.autosave && changesCount) emitChange();
});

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

.textarea {
  resize: vertical;
  font-family: inherit;
  min-height: 72px;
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

/* ---- Image Upload ---- */
.hidden-file {
  display: none;
}

.image-upload-area {
  border: 2px dashed var(--neutral-300, var(--line-2));
  border-radius: 10px;
  padding: 28px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  color: var(--neutral-400, var(--ink-4));
  transition: border-color 0.2s, color 0.2s;
}

.image-upload-area:hover {
  border-color: var(--brand-gold, var(--brand-gold));
  color: var(--brand-gold, var(--brand-gold));
}

.upload-text {
  font-size: 13px;
  font-weight: 600;
}

.image-preview-wrap {
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--neutral-200, var(--line));
}

.image-preview {
  width: 100%;
  max-height: 180px;
  object-fit: cover;
  display: block;
}

.image-preview-actions {
  display: flex;
  gap: 8px;
  padding: 8px 10px;
  background: var(--neutral-50, var(--sunken));
}

.image-action-btn {
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-main);
  transition: opacity 0.15s;
}

.image-action-btn:hover {
  opacity: 0.7;
}

.image-action-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.image-action-btn--remove {
  color: var(--error, #dc2626);
}

/* ---- Show title toggle ---- */
.toggle-row {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  text-transform: none;
  font-weight: 500;
  margin: 0;
}

.toggle-switch {
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: 11px;
  background: var(--neutral-300, var(--line-2));
  transition: background 0.2s ease;
  flex-shrink: 0;
}

.toggle-switch.on {
  background: var(--brand-gold, var(--brand-gold));
}

.toggle-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--card);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
  transition: transform 0.2s ease;
}

.toggle-switch.on .toggle-knob {
  transform: translateX(18px);
}

.toggle-label {
  font-size: 13px;
  color: var(--dash-ink, #1a1a1a);
}

.image-upload-area {
  width: 100%;
  background: none;
  font: inherit;
}

.toggle-row {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
}

.field-label-text {
  font-size: 12px;
  font-weight: 700;
  margin: 0 0 6px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--neutral-500);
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
