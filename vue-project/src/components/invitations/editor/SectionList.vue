<template>
  <div ref="rootRef" class="section-list" :data-testid="testId">
    <!-- The open section: its panel, with the way back to the list. -->
    <div
      v-if="openSection"
      :id="panelId(openSection.key)"
      class="section-list__panel"
      role="region"
      :aria-labelledby="titleId(openSection.key)"
      :data-open-section="openSection.key"
      @keydown.esc="onEscape"
    >
      <div class="section-list__panel-head">
        <button
          ref="backRef"
          type="button"
          class="section-list__back"
          data-testid="section-back"
          @click="emit('back')"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
          {{ t('editSection.sectionList.back') }}
        </button>
        <h2 :id="titleId(openSection.key)" class="section-list__panel-title">{{ openSection.label }}</h2>
        <span
          v-if="hasVisibilitySwitch(openSection) && sectionVisibility[openSection.key] === false"
          class="section-list__hidden"
          data-testid="section-hidden-badge"
        >{{ t('editSection.sectionStates.hiddenBadge') }}</span>
        <!-- The same show/hide switch as the section's row, while it is open -->
        <button
          v-if="hasVisibilitySwitch(openSection)"
          type="button"
          role="switch"
          class="section-list__toggle"
          :class="{ 'section-list__toggle--on': sectionVisibility[openSection.key] !== false }"
          :aria-checked="sectionVisibility[openSection.key] !== false ? 'true' : 'false'"
          :aria-label="t('editSection.sectionStates.toggleShow', { section: openSection.label })"
          :title="sectionVisibility[openSection.key] === false ? t('editSection.showSection') : t('editSection.hideSection')"
          :data-section-toggle="openSection.key"
          @click="emit('toggle-visibility', openSection.key)"
        >
          <span class="section-list__toggle-knob"></span>
        </button>
      </div>
      <div class="section-list__panel-body">
        <slot :name="openSection.key" />
      </div>
    </div>

    <!-- The list: every section the design shows, in the invitation's order. -->
    <div v-else role="group" :aria-label="t('editSection.sectionList.label')">
    <div v-for="group in groups" :key="group.key" class="section-list__group" :data-section-group="group.key">
    <h3 v-if="group.heading" :id="`${idPrefix}-group-${group.key}`" class="section-list__heading">{{ group.heading }}</h3>
    <ul class="section-list__rows" :aria-labelledby="group.heading ? `${idPrefix}-group-${group.key}` : undefined">
      <li
        v-for="s in group.sections"
        :key="s.key"
        class="section-list__row"
        :data-section-row="s.key"
      >
        <button
          :id="triggerId(s.key)"
          type="button"
          class="section-list__open"
          :data-section-trigger="s.key"
          @click="emit('open', s.key)"
        >
          <span class="section-list__icon" aria-hidden="true" v-html="s.icon"></span>
          <span class="section-list__label">{{ s.label }}</span>
          <!-- INV-402: hidden in words, not only by the switch's colour -->
          <span
            v-if="hasVisibilitySwitch(s) && sectionVisibility[s.key] === false"
            class="section-list__hidden"
            data-testid="section-hidden-badge"
          >{{ t('editSection.sectionStates.hiddenBadge') }}</span>
          <svg class="section-list__chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
        <button
          v-if="hasVisibilitySwitch(s)"
          type="button"
          role="switch"
          class="section-list__toggle"
          :class="{ 'section-list__toggle--on': sectionVisibility[s.key] !== false }"
          :aria-checked="sectionVisibility[s.key] !== false ? 'true' : 'false'"
          :aria-label="t('editSection.sectionStates.toggleShow', { section: s.label })"
          :title="sectionVisibility[s.key] === false ? t('editSection.showSection') : t('editSection.hideSection')"
          :data-section-toggle="s.key"
          @click="emit('toggle-visibility', s.key)"
        >
          <span class="section-list__toggle-knob"></span>
        </button>
      </li>
    </ul>
    </div>
    </div>
  </div>
</template>

<script setup>
/*
 * The editor's one list of sections (TD-06 §3): Info, the invitation's
 * sections in the order guests read them, then "Изглед". A click opens a
 * section here, in place of the list; inside it at most one level more (an
 * item of a list, with its own "Back"). The same list on the desktop sidebar
 * and in the phone sheet.
 */
import { computed, nextTick, provide, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { focusIsLost } from '@/utils/focusTrap';

const { t } = useI18n();

const props = defineProps({
  /** [{ key, label, icon, mandatory?, switch? }] — already only what the design shows. */
  sections: { type: Array, required: true },
  activeSection: { type: String, default: null },
  sectionVisibility: { type: Object, default: () => ({}) },
  /** Ids differ between the sidebar and the sheet (never mounted together, but kept apart). */
  idPrefix: { type: String, default: 'section-list' },
  testId: { type: String, default: 'section-list' },
});

const emit = defineEmits(['open', 'back', 'toggle-visibility']);

// The sections' forms render inline here (BaseModal: no overlay).
provide('editPanelMode', ref(true));

const rootRef = ref(null);
const backRef = ref(null);

const openSection = computed(() => props.sections.find((s) => s.key === props.activeSection) || null);

// The list in four parts: the basics, what the invitation says, the reply form,
// the look. A part named as its one row needs no heading over it.
const GROUPS = [
  { key: 'basics', has: ['info', 'company', 'school'] },
  { key: 'rsvp', has: ['rsvp'] },
  { key: 'look', has: ['look'] },
];
const groups = computed(() => {
  const out = [];
  for (const s of props.sections) {
    const key = GROUPS.find((g) => g.has.includes(s.key))?.key || 'content';
    let group = out.find((g) => g.key === key);
    if (!group) out.push(group = { key, heading: key === 'content' ? t('editSection.sectionList.content') : '', sections: [] });
    group.sections.push(s);
  }
  return out;
});

const triggerId = (key) => `${props.idPrefix}-trigger-${key}`;
const panelId = (key) => `${props.idPrefix}-panel-${key}`;
const titleId = (key) => `${props.idPrefix}-title-${key}`;

/**
 * Whether a control gets the show/hide switch: not a mandatory section, and
 * not one whose visibility the invitation does not draw (`switch: false`).
 */
function hasVisibilitySwitch(section) {
  return !!section && !section.mandatory && section.switch !== false;
}

function onEscape(e) {
  if (e.defaultPrevented) return;
  e.preventDefault();
  emit('back');
}

// INV-503: the list item that opened a section is gone — the way back takes
// the focus; closing a section gives it back to that section's row. Only when
// the focus was here (or in the phone sheet around it, or nowhere, or on the
// invitation's "Edit" button).
watch(openSection, (now, before) => {
  const active = document.activeElement;
  const dialog = rootRef.value?.closest?.('[role="dialog"]');
  const wasHere = rootRef.value?.contains(active) || focusIsLost()
    || (dialog && dialog.contains(active))
    || !!active?.closest?.('.preview-frame [data-edit-section]');
  if (!wasHere) return;
  nextTick(() => {
    if (now) backRef.value?.focus();
    else if (before) document.getElementById(triggerId(before.key))?.focus();
  });
}, { flush: 'pre' });

defineExpose({ focusBack: () => backRef.value?.focus() });
</script>

<style scoped>
.section-list__rows {
  list-style: none;
  margin: 0;
  padding: 0;
}

.section-list__group + .section-list__group {
  border-top: 8px solid var(--sunken);
}

.section-list__heading {
  margin: 0;
  padding: 14px 16px 6px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-3);
}

.section-list__row {
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--line);
}

.section-list__open {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 0;
  background: none;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-2);
  text-align: left;
  cursor: pointer;
}

.section-list__open:hover {
  background: var(--sunken);
}

.section-list__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  color: var(--ink-3);
  flex-shrink: 0;
}

.section-list__icon :deep(svg) {
  width: 18px;
  height: 18px;
}

.section-list__label {
  flex: 1;
}

.section-list__chevron {
  color: var(--ink-4);
  flex-shrink: 0;
}

.section-list__hidden {
  padding: 0 6px;
  border: 1px dashed currentColor;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: var(--neutral-600, var(--ink-3));
}

.section-list__toggle {
  position: relative;
  flex-shrink: 0;
  width: 36px;
  height: 20px;
  margin-right: 16px;
  padding: 0;
  border: none;
  border-radius: 10px;
  background: var(--line-2);
  cursor: pointer;
  transition: background 0.2s;
}

.section-list__toggle--on {
  background: #059669;
}

.section-list__toggle-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--card);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transition: transform 0.2s;
}

.section-list__toggle--on .section-list__toggle-knob {
  transform: translateX(16px);
}

.section-list__panel-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
}

.section-list__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line-2);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink-2);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.section-list__panel-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-family: inherit;
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
}

.section-list__panel-body {
  padding: 12px 16px 16px;
}

.section-list__open:focus-visible,
.section-list__toggle:focus-visible,
.section-list__back:focus-visible {
  outline: 3px solid var(--moss, #5e7f58);
  outline-offset: 2px;
}
</style>
