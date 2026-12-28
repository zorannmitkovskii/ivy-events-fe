<template>
  <div class="gp-bar__group-notes" :data-testid="'publish-group-' + group">
    <h3 :id="'gp-group-' + group" class="gp-bar__group-title">
      {{ t('editSection.prePublish.groups.' + group, { count: notes.length }) }}
    </h3>
    <ul class="gp-bar__list" :aria-labelledby="'gp-group-' + group">
      <li
        v-for="n in notes"
        :key="n.id"
        class="gp-note"
        :class="['gp-note--' + n.kind, { 'gp-note--blocker': group === 'blockers' }]"
        data-testid="preview-note"
        :data-kind="n.kind"
        :data-section="n.section"
        :data-severity="group"
      >
        <span class="gp-note__kind">{{ t('editSection.guestPreview.kinds.' + n.kind) }}</span>
        <span class="gp-note__text">{{ noteText(n) }}</span>
        <button
          v-if="n.action === NOTE_ACTIONS.EDIT"
          type="button"
          class="gp-note__action"
          :aria-label="t('editSection.guestPreview.openIn', { section: sectionName(n.section) })"
          data-testid="preview-note-edit"
          @click="emit('edit', n)"
        >{{ t('editSection.guestPreview.edit') }}</button>
        <button
          v-else-if="n.action === NOTE_ACTIONS.PRIVATE_LINK"
          type="button"
          class="gp-note__action"
          data-testid="preview-note-private"
          @click="emit('private')"
        >{{ t('editSection.guestPreview.showPrivate') }}</button>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n';
import { NOTE_ACTIONS } from '@/utils/guestPreviewNotes';

/** One group of the guest preview's notes (GuestPreviewBar), each with its way to the editor. */
const props = defineProps({
  group: { type: String, required: true },
  notes: { type: Array, required: true },
  timezone: { type: String, default: '' },
});
const emit = defineEmits(['edit', 'private']);
const { t } = useI18n();

function sectionName(section) {
  if (section === 'design') return t('editSection.designSwitch.title');
  return t('editSection.controls.' + section);
}

function designHiddenText(h) {
  if (h.kind === 'storyPhotos' && h.shown > 0) {
    return t('editSection.designSwitch.hidden.storyPhotosSome', { count: h.count, shown: h.shown });
  }
  return t(`editSection.designSwitch.hidden.${h.kind}`, { count: h.count });
}

function noteText(n) {
  // What the Info panel itself says about the field (INV-104 messages).
  if (n.textKey === 'missingField') return t(n.params.messageKey, { timezone: props.timezone });
  const params = { section: sectionName(n.section), count: n.params.count, timezone: props.timezone };
  if (n.textKey === 'designHidden') params.item = designHiddenText(n.params.item);
  return t('editSection.guestPreview.notes.' + n.textKey, params);
}
</script>

<style scoped>
.gp-bar__list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gp-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 6px 8px;
  border-radius: 8px;
  border-left: 4px solid #98a2b3;
  background: #f9fafb;
}

.gp-note--missing { border-left-color: #b42318; }
.gp-note--blocker { background: #fef3f2; }

.gp-bar__group-notes + .gp-bar__group-notes {
  margin-top: 10px;
}

.gp-bar__group-title {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 700;
}
.gp-note--hidden,
.gp-note--empty { border-left-color: #667085; }
.gp-note--example { border-left-color: #b54708; }

.gp-note__kind {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid currentColor;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

.gp-note__text {
  flex: 1 1 220px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.gp-note__action {
  min-height: 36px;
  font-size: 13px;
}


.gp-note__action {
  display: inline-flex;
  align-items: center;
  padding: 6px 12px;
  border: 1px solid rgba(16, 24, 40, 0.2);
  border-radius: 10px;
  background: #fff;
  color: inherit;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.gp-note__action:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}
</style>
