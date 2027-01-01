<template>
  <BaseModal :open="open" :title="t('guestImport.title')" @close="close">
    <PlanningNotice v-if="planningLocked()" />
    <div v-else class="guest-import" data-testid="guest-import">
      <ol class="steps">
        <li v-for="(name, index) in STEPS" :key="name" :aria-current="name === currentStep ? 'step' : undefined">
          {{ index + 1 }}. {{ t(`guestImport.steps.${name}`) }}
        </li>
      </ol>

      <template v-if="step === 'file'">
        <label
          class="drop"
          :class="{ 'drop--over': dragging, 'drop--busy': busy === 'reading' }"
          data-testid="import-drop"
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <input
            class="drop-input"
            type="file"
            accept=".xlsx,.csv"
            :disabled="!!busy"
            aria-describedby="guest-import-hint"
            data-testid="import-file"
            @change="onPick"
          />
          <span class="drop-title">{{ busy === "reading" ? t("guestImport.reading") : t("guestImport.choose") }}</span>
          <span id="guest-import-hint" class="drop-hint">{{ t("guestImport.hint") }}</span>
        </label>
        <button
          type="button"
          class="link"
          :disabled="!!busy"
          data-testid="import-template"
          @click="downloadTemplate(`${t('guestImport.templateFile')}.xlsx`)"
        >
          {{ t("guestImport.template") }}
        </button>
        <GuestImportPlaces :event-id="eventId" />
        <p class="note">{{ t("guestImport.safe") }}</p>
      </template>

      <template v-else>
        <p class="file-name">{{ file.name }}</p>
        <GuestImportColumns :columns="preview.columns" :chosen="columns" :has-name="preview.hasName" :disabled="!!busy" @choose="nameColumn" />
        <GuestImportPreview v-if="preview.hasName !== false" :preview="preview" :decisions="decisions" :disabled="!!busy" @decide="decide" />
        <button
          v-if="preview.errorCount"
          type="button"
          class="link"
          :disabled="!!busy"
          data-testid="import-errors"
          @click="downloadErrors(`${t('guestImport.errorsFile')}.xlsx`)"
        >
          {{ t("guestImport.downloadErrors") }}
        </button>
      </template>

      <p v-if="errorCode" class="err" role="alert" data-testid="import-error">{{ t(`guestImport.errors.${errorCode}`) }}<template v-if="errorReference"> {{ t('errors.reference', { reference: errorReference }) }}</template></p>
    </div>

    <template #footer>
      <ButtonMain v-if="step === 'preview'" variant="outline" :disabled="!!busy" data-testid="import-other" @click="reset">
        {{ t("guestImport.otherFile") }}
      </ButtonMain>
      <ButtonMain v-else variant="outline" @click="close">{{ t("common.cancel") }}</ButtonMain>
      <ButtonMain
        v-if="step === 'preview'"
        variant="main"
        :disabled="!importable || !!busy"
        :loading="busy === 'importing'"
        data-testid="import-confirm"
        @click="onConfirm"
      >
        {{ busy === "importing" ? t("guestImport.importing") : t("guestImport.confirm", { n: importable }, importable) }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import PlanningNotice from "@/components/dashboard/packages/PlanningNotice.vue";
import { planningLocked } from "@/store/eventPackages.store";
import { computed, onBeforeUnmount, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import GuestImportPreview from "@/components/dashboard/guests/GuestImportPreview.vue";
import GuestImportColumns from "@/components/dashboard/guests/GuestImportColumns.vue";
import GuestImportPlaces from "@/components/dashboard/guests/GuestImportPlaces.vue";
import { useGuestImport } from "@/composables/useGuestImport";

const STEPS = ["file", "preview", "import"];

const props = defineProps({
  open: { type: Boolean, default: false },
  eventId: { type: String, default: "" },
});
const emit = defineEmits(["close", "imported"]);

const { t, locale } = useI18n();
const dragging = ref(false);
const {
  file, preview, columns, decisions, busy, errorCode, errorReference, step, importable,
  reset, choose, nameColumn, decide, confirm, downloadTemplate, downloadErrors,
} = useGuestImport(toRef(props, "eventId"), locale);

const currentStep = computed(() => (busy.value === "importing" ? "import" : step.value));

watch(() => props.open, (open) => { if (open) reset(); });
onBeforeUnmount(reset);

function close() {
  // The server finishes what it started; closing now would hide the outcome.
  if (busy.value === "importing") return;
  reset();
  emit("close");
}

function onPick(event) {
  const [picked] = event.target.files;
  // So that the same file, corrected, can be picked again.
  event.target.value = "";
  if (picked) choose(picked);
}

function onDrop(event) {
  dragging.value = false;
  const [dropped] = event.dataTransfer?.files ?? [];
  if (dropped && !busy.value) choose(dropped);
}

async function onConfirm() {
  const result = await confirm();
  if (!result) return;
  emit("imported", result);
  close();
}
</script>

<style>
/* The dialog is shared and narrow; a table of guests needs the room. */
.ivy-modal:has(.guest-import) { max-width: 860px; }
/* Fifty rows are taller than the screen; the button to import them stays in view. */
.ivy-modal:has(.guest-import) .ivy-modal__footer { position: sticky; bottom: 0; background: var(--surface); }
</style>

<style scoped>
.guest-import { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; color: var(--ink); }

.steps { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 0; padding: 0; list-style: none; font-size: 13px; color: var(--ink-3); }
.steps [aria-current] { font-weight: 700; color: var(--brand-strong); }

.drop {
  position: relative;
  display: grid;
  gap: 6px;
  justify-items: center;
  padding: 36px 20px;
  text-align: center;
  border: 2px dashed var(--line);
  border-radius: 14px;
  cursor: pointer;
}

.drop--over, .drop:hover { border-color: var(--brand-strong); }
.drop--busy { cursor: progress; }
.drop:has(.drop-input:focus-visible) { outline: 3px solid var(--brand-strong); outline-offset: 2px; }
.drop-input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.drop-title { font-weight: 700; }
.drop-hint, .note { font-size: 13px; color: var(--ink-3); }
.note, .file-name { margin: 0; }
.file-name { font-weight: 600; overflow-wrap: anywhere; }

.link {
  justify-self: start;
  min-height: 36px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--brand-strong);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}

.link:disabled { opacity: 0.6; cursor: default; }
.link:focus-visible { outline: 3px solid var(--brand-strong); outline-offset: 2px; }
.err { margin: 0; color: var(--error); font-weight: 600; }
</style>
