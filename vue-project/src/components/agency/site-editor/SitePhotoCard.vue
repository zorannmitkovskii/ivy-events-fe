<template>
  <li class="se-photo-card">
    <img :src="photo.url" :alt="photo.alt || photo.caption || ''" loading="lazy" />
    <div class="se-photo-words">
      <p class="se-photo-state" :class="{ on: photo.approval }">
        {{ photo.approval
          ? t('agencySite.editor.photoPublic', { day: dayText(photo.approvedAt?.slice(0, 10), locale) })
          : t('agencySite.editor.photoHidden') }}
      </p>
      <label>{{ t('agencySite.editor.fields.photoCaption') }}
        <input v-model="words.caption" maxlength="120" /></label>
      <label>{{ t('agencySite.editor.fields.photoAlt') }}
        <input v-model="words.alt" maxlength="160" /></label>
      <label>{{ t('agencySite.editor.fields.approval') }}
        <input v-model="words.approval" maxlength="200" :placeholder="t('agencySite.editor.approvalPlaceholder')" />
        <small>{{ t('agencySite.editor.approvalHint') }}</small></label>
      <div class="se-photo-actions">
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="$emit('save', { ...words })">{{ t('agencySite.editor.save') }}</button>
        <button v-if="photo.approval" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('save', { ...words, approval: '' })">
          {{ t('agencySite.editor.withdraw') }}
        </button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy || first" :aria-label="t('agencySite.editor.moveUp')" @click="$emit('move', -1)">↑</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy || last" :aria-label="t('agencySite.editor.moveDown')" @click="$emit('move', 1)">↓</button>
        <button type="button" class="btn btn-ghost btn-sm se-danger" :disabled="busy" @click="$emit('remove')">{{ t('agencySite.editor.remove') }}</button>
      </div>
    </div>
  </li>
</template>

<script setup>
/** One photo of a project: its words, its place, and who allowed it to be public. */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'

const props = defineProps({
  photo: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  first: { type: Boolean, default: false },
  last: { type: Boolean, default: false },
})
defineEmits(['save', 'move', 'remove'])

const { t, locale } = useI18n()
const words = ref({})
watch(() => props.photo, (photo) => {
  words.value = { caption: photo.caption || '', alt: photo.alt || '', approval: photo.approval || '' }
}, { immediate: true })
</script>

<style scoped>
.se-photo-card {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--line);
}

.se-photo-card img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 8px;
}

.se-photo-words {
  display: grid;
  gap: 8px;
}

.se-photo-words label {
  display: block;
  color: var(--ink-3);
  font-size: 12.5px;
  font-weight: 600;
}

.se-photo-words input {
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

.se-photo-words small {
  display: block;
  margin-top: 4px;
  font-weight: 400;
}

.se-photo-state {
  margin: 0;
  color: var(--ink-3);
  font-size: 13px;
}

.se-photo-state.on {
  color: var(--ivy);
  font-weight: 600;
}

.se-photo-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.se-danger {
  color: var(--red, #a33a2b);
}

@media (max-width: 560px) {
  .se-photo-card {
    grid-template-columns: 1fr;
  }
}
</style>
