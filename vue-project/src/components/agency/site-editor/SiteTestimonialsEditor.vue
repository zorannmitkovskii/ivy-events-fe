<template>
  <div class="se-testimonials">
    <p class="se-hint">{{ t('agencySite.editor.testimonialsHint') }}</p>

    <form v-for="draft in drafts" :key="draft.id || 'new'" class="se-testimonial" @submit.prevent="save(draft)">
      <h4 v-if="!draft.id">{{ t('agencySite.editor.newTestimonial') }}</h4>
      <p v-else class="se-state" :class="{ on: savedOf(draft)?.approval }">
        {{ savedOf(draft)?.approval ? t('agencySite.editor.testimonialPublic') : t('agencySite.editor.testimonialHidden') }}
      </p>
      <label>{{ t('agencySite.editor.fields.quote') }} *
        <textarea v-model="draft.quote" rows="3" maxlength="600" required></textarea></label>
      <label>{{ t('agencySite.editor.fields.author') }} *
        <input v-model="draft.author" maxlength="120" required /></label>
      <label>{{ t('agencySite.editor.fields.about') }}
        <input v-model="draft.about" maxlength="120" /></label>
      <label>{{ t('agencySite.editor.fields.approval') }}
        <input v-model="draft.approval" maxlength="200" :placeholder="t('agencySite.editor.approvalPlaceholder')" />
        <small>{{ t('agencySite.editor.approvalHint') }}</small></label>
      <div class="se-row">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">
          {{ draft.id ? t('agencySite.editor.save') : t('agencySite.editor.addTestimonial') }}
        </button>
        <button v-if="savedOf(draft)?.approval" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="save({ ...draft, approval: '' })">
          {{ t('agencySite.editor.withdraw') }}
        </button>
        <button v-if="draft.id" type="button" class="btn btn-ghost btn-sm se-danger" :disabled="busy" @click="remove(draft)">
          {{ t('agencySite.editor.remove') }}
        </button>
      </div>
    </form>

    <p v-if="error" class="se-error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** What clients said of the agency. Public only while it is written down who allowed it. */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { agencySiteService } from '@/services/agencySite.service'
import { getErrorMessage } from '@/services/apiError'
import { confirmDialog } from '@/composables/useConfirm'

const testimonials = defineModel('testimonials', { type: Array, required: true })
const emit = defineEmits(['changed'])

const { t } = useI18n()
const busy = ref(false)
const error = ref('')
const drafts = ref([])

const wordsOf = (one = {}) => ({
  id: one.id || null, quote: one.quote || '', author: one.author || '', about: one.about || '', approval: one.approval || '',
})
const savedOf = (draft) => testimonials.value.find((one) => one.id === draft.id)

watch(testimonials, (all) => {
  drafts.value = [...all.map(wordsOf), wordsOf()]
}, { immediate: true })

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
    emit('changed')
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

const save = ({ id, ...words }) => run(async () => {
  if (!id) {
    testimonials.value = [...testimonials.value, await agencySiteService.createTestimonial(words)]
    return
  }
  const saved = await agencySiteService.updateTestimonial(id, words)
  testimonials.value = testimonials.value.map((one) => (one.id === id ? saved : one))
})

async function remove({ id }) {
  if (!await confirmDialog(t('agencySite.editor.removeTestimonialAsk'), { confirmLabel: t('agencySite.editor.remove'), danger: true })) return
  await run(async () => {
    await agencySiteService.deleteTestimonial(id)
    testimonials.value = testimonials.value.filter((one) => one.id !== id)
  })
}
</script>

<style scoped>
.se-hint {
  margin: 0 0 12px;
  color: var(--ink-3);
  font-size: 13px;
}

.se-testimonial {
  display: grid;
  gap: 10px;
  margin-bottom: 12px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.se-testimonial h4,
.se-state {
  margin: 0;
}

.se-state {
  color: var(--ink-3);
  font-size: 13px;
}

.se-state.on {
  color: var(--ivy);
  font-weight: 600;
}

.se-testimonial label {
  color: var(--ink-3);
  font-size: 12.5px;
  font-weight: 600;
}

.se-testimonial input,
.se-testimonial textarea {
  display: block;
  width: 100%;
  min-height: 40px;
  margin-top: 4px;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
  font-weight: 400;
}

.se-testimonial small {
  display: block;
  margin-top: 4px;
  font-weight: 400;
}

.se-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.se-danger,
.se-error {
  color: var(--red, #a33a2b);
}

.se-error {
  font-size: 13px;
}
</style>
