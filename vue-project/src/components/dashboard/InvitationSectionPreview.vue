<template>
  <div class="dash-page" :data-testid="`preview-${section}`">
    <div class="dash-page-header preview-head">
      <div class="preview-head__text">
        <h1 class="dash-page-title">{{ title }}</h1>
        <p class="dash-page-subtitle" data-testid="preview-hint">{{ t('dashboardPreview.hint') }}</p>
      </div>
      <a
        class="btn btn-primary btn-sm preview-head__edit"
        :href="editorHref(section)"
        data-testid="edit-in-invitation"
        @click.prevent="openEditor(section)"
      >{{ t('dashboardPreview.editInInvitation') }}</a>
    </div>

    <div v-if="loading" class="preview-msg">{{ t('common.loading') }}</div>
    <div v-else-if="error" class="preview-msg preview-msg--error" role="alert">{{ error }}</div>
    <div v-else-if="empty" class="preview-empty" data-testid="preview-empty">
      <div class="preview-empty__title">{{ emptyTitle }}</div>
      <div class="preview-empty__sub">{{ t('dashboardPreview.emptyHint') }}</div>
    </div>
    <slot v-else />
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { useInvitationEditorLink } from '@/composables/useInvitationEditorLink'

/**
 * A dashboard page that shows one part of the invitation, read only (TD-06
 * §6): the programme, the story, the event details. Their content is edited
 * in one place, the invitation's editor, which "Edit in the invitation"
 * opens at that section.
 */
defineProps({
  title: { type: String, required: true },
  /** The editor's section (?section=): agendaList, story, details. */
  section: { type: String, required: true },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  empty: { type: Boolean, default: false },
  emptyTitle: { type: String, default: '' },
})

const { t } = useI18n()
const { editorHref, openEditor } = useInvitationEditorLink()
</script>

<style scoped>
.preview-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px 20px; }
.preview-head__text { min-width: 0; flex: 1 1 280px; }
.preview-head__edit { flex: none; min-height: 40px; display: inline-flex; align-items: center; }
.preview-msg { padding: 18px 0; color: var(--dash-muted); }
.preview-msg--error { color: #9a5e56; }
.preview-empty {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 24px;
  text-align: center;
}
.preview-empty__title { font-family: var(--font-display); font-size: 18px; color: var(--dash-charcoal); }
.preview-empty__sub { margin-top: 6px; font-size: 13px; color: var(--dash-muted); }
</style>
