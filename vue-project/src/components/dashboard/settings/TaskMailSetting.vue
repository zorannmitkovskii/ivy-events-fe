<template>
  <div v-if="setting" class="task-mail">
    <div class="text">
      <label class="name" :for="id">{{ t(`${texts}.label`) }}</label>
      <p>
        {{ setting.available ? t(`${texts}.hint`) : t(`${texts}.premiumOnly`) }}
        <button v-if="!setting.available" type="button" class="packages" @click="$emit('go-packages')">
          {{ t("settings.taskMail.packages") }}
        </button>
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <label class="switch">
      <input
        :id="id"
        type="checkbox"
        :checked="setting.enabled && setting.available"
        :disabled="!setting.available || saving"
        :data-testid="testId"
        @change="change($event.target)"
      />
      <span class="slider"></span>
    </label>
  </div>
</template>

<script setup>
import { computed, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import { getErrorMessage } from "@/services/apiError";
import { taskMailService } from "@/services/taskMail.service";
import { onboardingStore } from "@/store/onboarding.store";

/** A mail that can be turned off, saved the moment it is switched: not a part of the event's own form. */
const { t } = useI18n();
const id = useId();
defineEmits(["go-packages"]);
const props = defineProps({
  /** `get(eventId)` and `set(eventId, enabled)`, both answering `{ enabled, available }`. */
  service: { type: Object, default: () => taskMailService },
  /** Where its label, hint and premiumOnly are. */
  texts: { type: String, default: "settings.taskMail" },
  testId: { type: String, default: "task-mail-switch" },
});

const setting = ref(null);
const saving = ref(false);
const error = ref("");

const eventId = computed(() => onboardingStore.eventId);

watch(eventId, async (asked) => {
  setting.value = null;
  if (!asked) return;
  try {
    const loaded = await props.service.get(asked);
    if (asked === eventId.value) setting.value = loaded;
  } catch {
    // Without an answer the switch would show a guess, so it stays away.
  }
}, { immediate: true });

async function change(input) {
  saving.value = true;
  error.value = "";
  try {
    setting.value = await props.service.set(eventId.value, input.checked);
  } catch (failure) {
    input.checked = setting.value.enabled;
    error.value = getErrorMessage(failure);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.task-mail { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
.name { font-size: 14px; font-weight: 600; color: var(--neutral-700); }
.text p { margin: 4px 0 0; font-size: 13px; color: var(--neutral-500); }
.packages { border: 0; background: none; padding: 0; font: inherit; font-weight: 600; text-decoration: underline; color: var(--brand-main); cursor: pointer; }
.text .error { color: var(--error); font-weight: 600; }
.switch { position: relative; flex-shrink: 0; width: 44px; height: 24px; }
.switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.switch input:disabled { cursor: not-allowed; }
.slider { position: absolute; inset: 0; border-radius: 24px; background: var(--neutral-300, #ccc); pointer-events: none; transition: background 0.2s ease; }
.slider::before { content: ""; position: absolute; left: 3px; bottom: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform 0.2s ease; }
.switch input:checked + .slider { background: var(--brand-gold); }
.switch input:checked + .slider::before { transform: translateX(20px); }
.switch input:disabled + .slider { opacity: 0.5; }
.switch input:focus-visible + .slider { outline: 2px solid var(--brand-main); outline-offset: 2px; }
</style>
