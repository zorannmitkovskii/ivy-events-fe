<template>
  <div class="company-panel" data-testid="company-panel">
    <div v-for="f in FIELDS" :key="f" class="field">
      <label :for="`${uid}-${f}`">{{ t(`editSection.company.${f}`) }}</label>
      <component
        :is="f === 'tagline' ? 'textarea' : 'input'"
        :id="`${uid}-${f}`"
        class="input"
        :type="f === 'tagline' ? undefined : 'text'"
        :rows="f === 'tagline' ? 2 : undefined"
        :maxlength="COMPANY_LIMITS[f]"
        :placeholder="t(`editSection.company.${f}Example`)"
        :value="info[f]"
        :data-company-field="f"
        @input="change({ [f]: $event.target.value })"
      />
    </div>

    <h3 class="speakers__title">{{ t('editSection.company.speakers') }}</h3>
    <fieldset v-for="(speaker, i) in info.speakers" :key="i" class="speaker" data-testid="speaker">
      <legend class="speaker__legend">{{ t('editSection.company.speaker', { n: i + 1 }) }}</legend>
      <div v-for="f in SPEAKER_FIELDS" :key="f" class="field">
        <label :for="`${uid}-${i}-${f}`">{{ t(`editSection.company.speaker_${f}`) }}</label>
        <component
          :is="f === 'text' ? 'textarea' : 'input'"
          :id="`${uid}-${i}-${f}`"
          class="input"
          :type="f === 'text' ? undefined : 'text'"
          :rows="f === 'text' ? 2 : undefined"
          :maxlength="COMPANY_LIMITS[f]"
          :value="speaker[f]"
          :data-speaker-field="f"
          @input="changeSpeaker(i, { [f]: $event.target.value })"
        />
      </div>
      <div class="speaker__actions">
        <button v-if="i > 0" type="button" class="speaker__btn" data-testid="speaker-up" :aria-label="`${t('editSection.company.moveUp')}: ${nameOf(i)}`" @click="moveUp(i)">
          {{ t('editSection.company.moveUp') }}
        </button>
        <button type="button" class="speaker__btn speaker__btn--remove" data-testid="speaker-remove" :aria-label="t('editSection.a11y.deleteItem', { item: nameOf(i) })" @click="remove(i)">
          {{ t('common.delete') }}
        </button>
      </div>
    </fieldset>
    <button v-if="info.speakers.length < SPEAKERS_MAX" ref="addRef" type="button" class="speakers__add" data-testid="speaker-add" @click="add">
      + {{ t('editSection.company.addSpeaker') }}
    </button>
    <p class="company-panel__hint">{{ t('editSection.company.hint') }}</p>
  </div>
</template>

<script setup>
/*
 * A corporate invitation's company, kind of event, tagline and speakers.
 * Everything is optional: the invitation leaves out what is empty.
 */
import { computed, nextTick, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { COMPANY_LIMITS, SPEAKERS_MAX, companyInfoOf, emptySpeaker } from '@/utils/companyInfo';

const props = defineProps({ modelValue: { type: Object, default: null } });
const emit = defineEmits(['change']);

const { t } = useI18n();
const uid = useId();
const FIELDS = ['company', 'kind', 'tagline'];
const SPEAKER_FIELDS = ['name', 'role', 'text'];

const info = computed(() => companyInfoOf(props.modelValue));
const addRef = ref(null);

const change = (patch) => emit('change', { ...info.value, ...patch });
const nameOf = (i) => info.value.speakers[i].name.trim() || t('editSection.company.speaker', { n: i + 1 });

function changeSpeaker(index, patch) {
  change({ speakers: info.value.speakers.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
}

async function add() {
  const index = info.value.speakers.length;
  change({ speakers: [...info.value.speakers, emptySpeaker()] });
  await nextTick();
  document.getElementById(`${uid}-${index}-name`)?.focus();
}

async function remove(index) {
  change({ speakers: info.value.speakers.filter((_, i) => i !== index) });
  await nextTick();
  addRef.value?.focus();
}

function moveUp(index) {
  const speakers = [...info.value.speakers];
  [speakers[index - 1], speakers[index]] = [speakers[index], speakers[index - 1]];
  change({ speakers });
}
</script>

<style scoped>
.company-panel { padding: 20px; display: grid; gap: 14px; }
.field label { display: block; margin-bottom: 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--neutral-500, var(--ink-3)); }
.input { width: 100%; padding: 10px 12px; border: 2px solid var(--neutral-300, var(--line-2)); border-radius: 10px; background: var(--bg-main, #fff); font: inherit; font-size: 14px; color: var(--brand-main, var(--ink)); resize: vertical; }
.input:focus-visible, .speaker__btn:focus-visible, .speakers__add:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
.speakers__title { margin: 6px 0 0; padding-top: 14px; border-top: 1px solid var(--line); font-family: inherit; font-size: 13px; font-weight: 700; color: var(--ink); }
.speaker { min-width: 0; margin: 0; padding: 12px; display: grid; gap: 10px; border: 1px solid var(--line-2); border-radius: 10px; }
.speaker__legend { padding: 0 6px; font-size: 12px; font-weight: 700; color: var(--ink-2); }
.speaker__actions { display: flex; justify-content: flex-end; gap: 8px; }
.speaker__btn, .speakers__add { min-height: 40px; padding: 8px 12px; border: 1px solid var(--line-2); border-radius: 8px; background: #fff; font: inherit; font-size: 13px; font-weight: 600; color: var(--ink-2); cursor: pointer; }
.speaker__btn--remove { color: #b42318; }
.company-panel__hint { margin: 0; font-size: 12px; line-height: 1.45; color: var(--ink-3); }
</style>
