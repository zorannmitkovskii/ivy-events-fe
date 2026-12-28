<template>
  <aside class="edit-sidebar">
    <header class="edit-sidebar__header">
      <div class="edit-sidebar__header-left">
        <!-- TD-06 §4: everything saves by itself; "Done" closes the editor
             (a guest without an account is asked to sign up there). -->
        <button
          type="button"
          class="save-btn save-btn--active"
          data-testid="editor-save"
          @click="emit('save')"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          {{ doneLabel || t('editSection.done') }}
        </button>
        <SaveStatus
          class="edit-sidebar__status"
          :status="saveStatus"
          :detail="saveStatusDetail"
          :last-synced-at="lastSyncedAt"
          @retry="emit('retry-save')"
        />
      </div>
      <div class="edit-sidebar__header-right">
        <button
          type="button"
          class="preview-guest-btn"
          data-testid="preview-as-guest"
          @click="emit('preview-guest')"
        >
          {{ t('editSection.previewAsGuest') }}
        </button>
        <!-- INV-503: named for screen readers, the chosen one is pressed (not only darker) -->
        <div class="preview-devices" role="group" :aria-label="t('editSection.a11y.previewWidth')">
        <button
          type="button"
          class="preview-btn"
          :class="{ 'preview-btn--active': previewMode === 'mobile' }"
          :title="t('editSection.mobile')"
          :aria-label="t('editSection.mobile')"
          :aria-pressed="previewMode === 'mobile' ? 'true' : 'false'"
          data-preview-device="mobile"
          @click="emit('set-preview', 'mobile')"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
            <line x1="12" y1="18" x2="12.01" y2="18"/>
          </svg>
        </button>
        <button
          type="button"
          class="preview-btn"
          :class="{ 'preview-btn--active': previewMode === 'tablet' }"
          :title="t('editSection.tablet')"
          :aria-label="t('editSection.tablet')"
          :aria-pressed="previewMode === 'tablet' ? 'true' : 'false'"
          data-preview-device="tablet"
          @click="emit('set-preview', 'tablet')"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="4" y="2" width="16" height="20" rx="2" ry="2"/>
            <line x1="12" y1="18" x2="12.01" y2="18"/>
          </svg>
        </button>
        <button
          type="button"
          class="preview-btn"
          :class="{ 'preview-btn--active': previewMode === 'desktop' }"
          :title="t('editSection.desktop')"
          :aria-label="t('editSection.desktop')"
          :aria-pressed="previewMode === 'desktop' ? 'true' : 'false'"
          data-preview-device="desktop"
          @click="emit('set-preview', 'desktop')"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
            <line x1="8" y1="21" x2="16" y2="21"/>
            <line x1="12" y1="17" x2="12" y2="21"/>
          </svg>
        </button>
        </div>
      </div>
    </header>

    <!-- INV-801: undo / redo of this visit's changes -->
    <div v-if="history" class="edit-sidebar__history">
      <HistoryControls :state="history" @undo="emit('undo')" @redo="emit('redo')" />
    </div>

    <!-- Steps of a new invitation (INV-102) -->
    <div v-if="$slots.stepper" class="edit-sidebar__steps">
      <slot name="stepper" />
    </div>

    <div class="edit-sidebar__body">
      <SectionList
        :sections="sections"
        :active-section="activeSection"
        :section-visibility="sectionVisibility"
        id-prefix="edit-sidebar"
        @open="emit('open-section', $event)"
        @back="emit('back')"
        @toggle-visibility="emit('toggle-visibility', $event)"
      >
        <template v-for="sec in sections" :key="sec.key" #[sec.key]>
          <slot :name="sec.key" />
        </template>
      </SectionList>
    </div>
  </aside>
</template>

<script setup>
import { useI18n } from "vue-i18n";
import SaveStatus from "@/components/invitations/shared/SaveStatus.vue";
import HistoryControls from "@/components/invitations/shared/HistoryControls.vue";
import SectionList from "@/components/invitations/editor/SectionList.vue";

/*
 * The editor's sidebar on a computer: "Done" with the save status next to it,
 * preview as a guest, undo / redo, the steps of a new invitation, and the one
 * list of sections (TD-06 §3, SectionList).
 */
const { t } = useI18n();

defineProps({
  sections: { type: Array, required: true },
  activeSection: { type: String, default: null },
  /** What the main button does here, in words. */
  doneLabel: { type: String, default: '' },
  previewMode: { type: String, default: 'desktop' },
  sectionVisibility: { type: Object, default: () => ({}) },
  saveStatus: { type: String, default: 'idle' },
  saveStatusDetail: { type: String, default: null },
  lastSyncedAt: { type: Date, default: null },
  // INV-801: { canUndo, canRedo, undoWhat, redoWhat } — null: no undo/redo here.
  history: { type: Object, default: null },
});

const emit = defineEmits(["open-section", "back", "toggle-visibility", "save", "set-preview", "retry-save", "preview-guest", "undo", "redo"]);
</script>

<style scoped>
.edit-sidebar {
  height: 100vh;
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-left: 1px solid var(--line);
  overflow: hidden;
}

/* "Done" and the save status first; the preview buttons beside them where
   the sidebar is wide enough, else on a line of their own below. */
.edit-sidebar__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  gap: 8px;
}

.edit-sidebar__steps {
  padding: 8px 12px 4px;
  border-bottom: 1px solid var(--line);
}

.edit-sidebar__header-left {
  flex: 1 1 auto;
  max-width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.edit-sidebar__header-left > .save-btn {
  flex: 0 0 auto;
}

.edit-sidebar__status {
  flex: 0 1 auto;
  min-width: 0;
  font-size: 12px;
}

.edit-sidebar__header-right {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.edit-sidebar__history {
  display: flex;
  justify-content: flex-start;
  padding: 8px 16px;
  border-bottom: 1px solid var(--line);
}

.save-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid var(--line-2);
  border-radius: 8px;
  background: #fff;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-4);
  cursor: not-allowed;
  transition: all 0.2s;
  font-family: inherit;
}

.save-btn--active {
  background: #059669;
  border-color: #059669;
  color: #fff;
  cursor: pointer;
}

.save-btn--active:hover {
  background: #047857;
}

.preview-guest-btn {
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  color: var(--ink-2);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.preview-guest-btn:hover {
  border-color: var(--ink-4);
}

.preview-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  color: var(--ink-4);
  cursor: pointer;
  transition: all 0.15s;
}

.preview-btn:hover {
  border-color: var(--ink-4);
  color: var(--ink-2);
}

.preview-btn--active {
  border-color: var(--ink-2);
  background: var(--sunken);
  color: var(--ink-2);
}

.edit-sidebar__body {
  flex: 1;
  overflow-y: auto;
}

.preview-btn:focus-visible,
.save-btn:focus-visible,
.preview-guest-btn:focus-visible {
  outline: 3px solid var(--moss, #5e7f58);
  outline-offset: 2px;
}

.preview-devices {
  display: flex;
  gap: 4px;
}

</style>
