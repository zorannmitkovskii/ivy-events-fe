<template>
  <fieldset class="questions" data-testid="rsvp-questions">
    <legend>{{ t('editSection.questions.title') }}</legend>
    <p class="hint">{{ t('editSection.questions.hint', { max: MAX_QUESTIONS }) }}</p>

    <p v-if="locked" class="hint" role="status" data-testid="rsvp-questions-locked">
      <b>{{ t('packages.planning.title') }}</b>
      <router-link :to="{ name: 'dashboard.packages', params: { lang: locale } }" target="_blank">{{ t('packages.planning.action') }}</router-link>
    </p>

    <template v-else>
      <div v-for="(question, i) in questions" :key="question.id" class="question" data-testid="rsvp-question">
        <label class="label" :for="`${uid}-text-${i}`">{{ t('editSection.questions.text', { n: i + 1 }) }}</label>
        <input
          :id="`${uid}-text-${i}`"
          class="input"
          type="text"
          :maxlength="MAX_QUESTION_LENGTH"
          :value="question.text"
          :placeholder="t('editSection.questions.textPh')"
          @input="change(i, { text: $event.target.value })"
        />

        <label class="label" :for="`${uid}-options-${i}`">{{ t('editSection.questions.options') }}</label>
        <textarea
          :id="`${uid}-options-${i}`"
          class="input"
          rows="3"
          :value="typed[question.id] ?? question.options.join('\n')"
          :placeholder="t('editSection.questions.optionsPh')"
          @input="changeOptions(i, $event.target.value)"
        ></textarea>

        <button type="button" class="link" :aria-label="t('editSection.questions.removeN', { n: i + 1 })" @click="remove(i)">
          {{ t('common.remove') }}
        </button>
      </div>

      <button v-if="questions.length < MAX_QUESTIONS" type="button" class="add" data-testid="rsvp-question-add" @click="add">
        + {{ t('editSection.questions.add') }}
      </button>
    </template>
  </fieldset>
</template>

<script setup>
/** The couple's own questions, written where the rest of the reply form is set. */
import { computed, reactive, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { loadEventPackages, planningLocked } from '@/store/eventPackages.store'
import { MAX_QUESTIONS, MAX_QUESTION_LENGTH, newQuestion, optionsFrom } from '@/utils/guestQuestions'

const props = defineProps({ modelValue: { type: Array, default: () => [] } })
const emit = defineEmits(['update:modelValue'])

const { t, locale } = useI18n()
const uid = useId()
// The editor has no menu, which is what reads the event's packages elsewhere.
const eventId = useRoute()?.query?.eventId
if (eventId) loadEventPackages(String(eventId))
const locked = computed(planningLocked)
const questions = computed(() => props.modelValue || [])
/** Options as typed: an empty last line is where the next one starts. */
const typed = reactive({})

function change(index, fields) {
  emit('update:modelValue', questions.value.map((each, i) => (i === index ? { ...each, ...fields } : each)))
}
function changeOptions(index, lines) {
  typed[questions.value[index].id] = lines
  change(index, { options: optionsFrom(lines) })
}
function add() {
  emit('update:modelValue', [...questions.value, newQuestion()])
}
function remove(index) {
  emit('update:modelValue', questions.value.filter((_, i) => i !== index))
}
</script>

<style scoped>
.questions { display: flex; flex-direction: column; gap: 12px; min-width: 0; margin: 0; padding: 0; border: 0; }
legend { padding: 0; font-size: 14px; font-weight: 600; color: var(--ink-2); }
.hint { margin: 0; font-size: 13px; line-height: 1.4; color: var(--neutral-600, var(--ink-3)); }
.question { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid var(--line-2); border-radius: 8px; }
.label { font-size: 13px; font-weight: 600; color: var(--ink-2); }
.input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid var(--line-2); border-radius: 8px; background: #fff; font: inherit; font-size: 16px; color: var(--ink); resize: vertical; }
.link, .add { min-height: 44px; border: 0; background: none; font: inherit; font-size: 14px; font-weight: 600; color: var(--ink-2); cursor: pointer; }
.link { align-self: flex-start; padding: 0; text-decoration: underline; }
.add { border: 1.5px dashed var(--line-2); border-radius: 8px; }
.input:focus-visible, .link:focus-visible, .add:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
</style>
