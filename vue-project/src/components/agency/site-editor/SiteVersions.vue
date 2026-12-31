<template>
  <section class="se-versions">
    <h3>{{ t('agencySite.versions.title') }}</h3>
    <p class="se-hint">{{ t('agencySite.versions.hint') }}</p>
    <p v-if="!versions.length">{{ t('agencySite.versions.none') }}</p>
    <ul v-else>
      <li v-for="version in versions" :key="version.number">
        <span>
          <strong>{{ t('agencySite.versions.number', { number: version.number }) }}</strong>
          {{ momentText(version.publishedAt, locale) }}
          <em v-if="version.live && published">{{ t('agencySite.versions.live') }}</em>
        </span>
        <button type="button" class="btn btn-ghost btn-sm" :aria-pressed="shown === version.number" :disabled="busy" @click="$emit('show', version.number)">
          {{ shown === version.number ? t('agencySite.versions.hide') : t('agencySite.versions.show') }}
        </button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="restore(version.number)">{{ t('agencySite.versions.restore') }}</button>
      </li>
    </ul>
  </section>
</template>

<script setup>
/** What was published and when. Going back puts the words into the draft; visitors see it only once published. */
import { useI18n } from 'vue-i18n'
import { confirmDialog } from '@/composables/useConfirm'
import { momentText } from '@/composables/useAdminNames'

defineProps({
  versions: { type: Array, required: true },
  published: { type: Boolean, default: false },
  /** The version the preview shows now. */
  shown: { type: Number, default: null },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['show', 'restore'])

const { t, locale } = useI18n()

async function restore(number) {
  if (await confirmDialog(t('agencySite.versions.ask', { number }), { confirmLabel: t('agencySite.versions.restore') })) {
    emit('restore', number)
  }
}
</script>

<style scoped>
.se-versions {
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.se-versions h3 {
  margin: 0 0 6px;
  font-size: 16px;
}

.se-hint {
  margin: 0 0 10px;
  color: var(--ink-3);
  font-size: 13px;
}

.se-versions ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.se-versions li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
  font-size: 14px;
}

.se-versions li span {
  flex: 1 1 200px;
}

.se-versions em {
  color: var(--ivy);
  font-style: normal;
  font-weight: 600;
}
</style>
