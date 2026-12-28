<template>
  <!--
    INV-602: the bar of the editor's "preview as a guest" (INV-104) — the way
    back to editing, a phone or computer view, the public or private link, and
    notes about what guests will not see or what is still an example, each
    leading to the exact place in the editor. The invitation itself is drawn
    below by the same renderer guests get.
  -->
  <section
    class="gp-bar"
    :aria-label="t('editSection.guestPreview.label')"
    data-testid="draft-preview-bar"
  >
    <div class="gp-bar__row">
      <p class="gp-bar__text">{{ t('editSection.previewBar.text') }}</p>
      <PreviewActions v-if="wide" :next="next" :can-save="canSave" :busy="busy" @back="emit('back')" @next="onNext" />
    </div>

    <div class="gp-bar__row gp-bar__row--controls">
      <div class="gp-bar__group" role="group" :aria-label="t('editSection.guestPreview.device')" data-testid="preview-device">
        <button
          v-for="d in DEVICES"
          :key="d"
          type="button"
          class="gp-bar__choice"
          :class="{ 'gp-bar__choice--on': device === d }"
          :aria-pressed="device === d ? 'true' : 'false'"
          :data-device="d"
          @click="emit('set-device', d)"
        >
          <span v-if="device === d" class="gp-bar__check" aria-hidden="true">✓</span>
          {{ t('editSection.guestPreview.' + d) }}
        </button>
      </div>

      <div class="gp-bar__group" role="group" :aria-label="t('editSection.guestPreview.link')" data-testid="preview-link">
        <button
          v-for="l in LINKS"
          :key="l"
          type="button"
          class="gp-bar__choice"
          :class="{ 'gp-bar__choice--on': privateLink === (l === 'private') }"
          :aria-pressed="privateLink === (l === 'private') ? 'true' : 'false'"
          :aria-describedby="LINK_HINT_ID"
          :data-link="l"
          @click="emit('set-private', l === 'private')"
        >
          <span v-if="privateLink === (l === 'private')" class="gp-bar__check" aria-hidden="true">✓</span>
          {{ t('editSection.guestPreview.' + l + 'Link') }}
        </button>
      </div>
      <p :id="LINK_HINT_ID" class="gp-bar__sr-only">{{ t('editSection.guestPreview.linkHint') }}</p>

      <button
        type="button"
        class="gp-bar__notes-toggle"
        :class="{ 'gp-bar__notes-toggle--some': folded.length }"
        :aria-expanded="notesOpen ? 'true' : 'false'"
        :aria-controls="NOTES_ID"
        data-testid="preview-notes-toggle"
        @click="notesOpen = !notesOpen"
      >
        <span aria-hidden="true">{{ folded.length ? 'i' : '✓' }}</span>
        {{ t('editSection.guestPreview.notesToggle', { count: folded.length }) }}
      </button>
      <p
        class="gp-bar__readiness"
        :class="ready ? 'gp-bar__readiness--ready' : 'gp-bar__readiness--blocked'"
        data-testid="publish-readiness"
        :data-ready="ready ? 'true' : 'false'"
      >
        <span aria-hidden="true">{{ ready ? '✓' : '!' }}</span>
        {{ ready
          ? t('editSection.prePublish.ready')
          : check.blockers.length
            ? t('editSection.prePublish.blocked', { count: check.blockers.length })
            : t('editSection.prePublish.toCheck', { count: checks.length }) }}
      </p>
    </div>

    <!-- What must be fixed, and what is still the example's: in sight, not in the notes -->
    <div v-if="!ready" ref="checksRef" class="gp-bar__checks" data-testid="preview-checks">
      <PreviewNoteGroup v-if="check.blockers.length" group="blockers" :notes="check.blockers" :timezone="timezone" @edit="emit('note-action', $event)" />
      <ul v-if="checks.length" class="gp-checks" :aria-label="t('editSection.guestPreview.checks.label')">
        <li v-for="c in checks" :key="c.id" class="gp-check" data-testid="preview-check" :data-check="c.id">
          <span class="gp-check__text"><span aria-hidden="true">! </span>{{ checkText(c) }}</span>
          <span class="gp-check__actions">
            <button
              v-for="a in c.actions"
              :key="a"
              type="button"
              class="gp-check__action"
              :data-action="a"
              @click="onCheck(c, a)"
            >{{ actionText(c, a) }}</button>
          </span>
        </li>
      </ul>
    </div>

    <div v-show="notesOpen" :id="NOTES_ID" class="gp-bar__notes" data-testid="preview-notes">
      <h2 class="gp-bar__notes-title">{{ t('editSection.guestPreview.notesTitle') }}</h2>
      <p v-if="!folded.length" class="gp-bar__none" data-testid="preview-notes-none">
        {{ t('editSection.guestPreview.noNotes') }}
      </p>
      <!-- Advice, what guests will not see, then what is only explained -->
      <template v-else>
        <PreviewNoteGroup
          v-for="g in groups"
          :key="g.key"
          :group="g.key"
          :notes="g.notes"
          :timezone="timezone"
          @edit="emit('note-action', $event)"
          @private="emit('set-private', true)"
        />
      </template>
    </div>

    <!-- The steps of a new invitation, while previewing it (INV-102) -->
    <div v-if="$slots.steps" class="gp-bar__steps">
      <slot name="steps" />
    </div>
  </section>
  <!-- A phone: the next action in one bar below the invitation, not over it -->
  <div v-if="!wide" class="gp-bottom" data-testid="preview-bottom-bar">
    <PreviewActions :next="next" :can-save="canSave" :busy="busy" @back="emit('back')" @next="onNext" />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { NOTE_KINDS } from '@/utils/guestPreviewNotes';
import { prePublishCheck, publishSeverity } from '@/utils/prePublishCheck';
import { useMediaQuery } from '@/composables/useMediaQuery';
import PreviewActions from '@/components/invitations/shared/PreviewActions.vue';
import PreviewNoteGroup from '@/components/invitations/shared/PreviewNoteGroup.vue';

const props = defineProps({
  // From guestPreviewNotes()
  notes: { type: Array, default: () => [] },
  // 'mobile' | 'desktop'
  device: { type: String, default: 'desktop' },
  privateLink: { type: Boolean, default: false },
  // The event's zone, for the date and deadline messages (INV-104).
  timezone: { type: String, default: '' },
  // From exampleChecks(): example times and basics to confirm, change or hide.
  checks: { type: Array, default: () => [] },
  // The main button: 'check' | 'save' | 'packages' | ''
  next: { type: String, default: '' },
  canSave: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  // Back from changing one of the checks: the focus goes to what is next.
  focusNext: { type: Boolean, default: false },
});

const emit = defineEmits(['back', 'set-device', 'set-private', 'note-action', 'check-action', 'next', 'focused']);
const { t } = useI18n();

const DEVICES = ['mobile', 'desktop'];
const LINKS = ['public', 'private'];
const NOTES_ID = 'guest-preview-notes';
const LINK_HINT_ID = 'guest-preview-link-hint';

const notesOpen = ref(false);

// INV-601: the same notes, weighed for publishing — blockers, advice, and
// notes that only explain the preview (never in the way of publishing).
const check = computed(() => prePublishCheck(props.notes));
const ready = computed(() => check.value.ready && !props.checks.length);
const LEFT_OUT = [NOTE_KINDS.HIDDEN, NOTE_KINDS.EMPTY];
const groups = computed(() => [
  { key: 'recommendations', notes: check.value.recommendations.filter((n) => !LEFT_OUT.includes(n.kind)) },
  { key: 'hidden', notes: check.value.recommendations.filter((n) => LEFT_OUT.includes(n.kind)) },
  { key: 'info', notes: props.notes.filter((n) => publishSeverity(n) === null) },
].filter((g) => g.notes.length));
const folded = computed(() => groups.value.flatMap((g) => g.notes));

const wide = useMediaQuery('(min-width: 641px)');
const checksRef = ref(null);

function checkText(c) {
  const what = c.fields?.map((f) => t('editSection.guestPreview.checks.what.' + f)).join(', ');
  return t('editSection.guestPreview.checks.' + c.textKey, { ...c.params, what });
}

function actionText(c, action) {
  if (action === 'hide') return t('editSection.guestPreview.checks.hide.' + c.textKey);
  return t(`editSection.guestPreview.checks.${c.item ? 'time' : 'basics'}.${action}`);
}

/** To the first thing left to settle, or to the button that goes on. */
function focusFirst() {
  const target = checksRef.value?.querySelector('button') || document.querySelector('[data-testid="preview-next"]');
  target?.scrollIntoView?.({ block: 'nearest' });
  target?.focus();
}

// A row settled here goes away with its button: the focus moves on. (Saving
// one on the server takes a moment, so it is awaited by the row leaving.)
function onCheck(c, action) {
  emit('check-action', c, action);
  if (action !== 'edit') settling.value = c.id;
}
const settling = ref('');
watch(() => props.checks, async (now) => {
  if (!settling.value || now.some((c) => c.id === settling.value)) return;
  settling.value = '';
  await nextTick();
  focusFirst();
});

function onNext(action) {
  if (action === 'check') focusFirst();
  else emit('next', action);
}

onMounted(async () => {
  if (!props.focusNext) return;
  await nextTick();
  focusFirst();
  emit('focused');
});
</script>

<style scoped>
.gp-bar {
  position: sticky;
  top: 0;
  z-index: 1500;
  display: grid;
  gap: 8px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid rgba(16, 24, 40, 0.12);
  box-shadow: 0 4px 16px rgba(16, 24, 40, 0.08);
  color: var(--ink, #101828);
  font-size: 14px;
}

.gp-bar__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.gp-bar__text {
  flex: 1 1 200px;
  margin: 0;
  font-weight: 600;
  line-height: 1.4;
}

.gp-bar__choice,
.gp-bar__notes-toggle,
.gp-check__action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid rgba(16, 24, 40, 0.2);
  background: #fff;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.gp-bar__group {
  display: inline-flex;
  gap: 4px;
}

/* Chosen: filled, a check mark and aria-pressed — not only a colour. */
.gp-bar__choice--on {
  background: var(--brand-main, #334338);
  border-color: var(--brand-main, #334338);
  color: #fff;
}

.gp-bar__notes-toggle--some {
  border-color: #667085;
}

.gp-bar__choice:focus-visible,
.gp-bar__notes-toggle:focus-visible,
.gp-check__action:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}

.gp-bar__checks {
  display: grid;
  gap: 8px;
  max-height: 32vh;
  overflow-y: auto;
}

.gp-checks {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gp-check {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 6px 10px;
  border-left: 4px solid #b54708;
  border-radius: 8px;
  background: #fffaeb;
}

.gp-check__text {
  flex: 1 1 260px;
  font-weight: 600;
  line-height: 1.4;
}

.gp-check__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* The cookie question stands above that bar, not on its buttons. */
:global(html:has(.gp-bottom) .cookie-consent) {
  bottom: calc(76px + env(safe-area-inset-bottom, 0px));
}

/* The next action on a phone: its own bar, under the invitation. */
.gp-bottom {
  order: 2;
  display: flex;
  gap: 8px;
  padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px));
  background: #fff;
  border-top: 1px solid rgba(16, 24, 40, 0.12);
}
.gp-bottom :deep(.gp-action) {
  flex: 1 1 0;
  min-width: 0;
  padding: 6px 8px;
  font-size: 13px;
}

.gp-bar__notes {
  max-height: 40vh;
  overflow-y: auto;
  border-top: 1px solid rgba(16, 24, 40, 0.08);
  padding-top: 8px;
}

.gp-bar__notes-title {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 700;
}

.gp-bar__none {
  margin: 0;
}

.gp-bar__readiness {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid currentColor;
  font-size: 13px;
  font-weight: 700;
}
.gp-bar__readiness--ready { color: #067647; }
.gp-bar__readiness--blocked { color: #b42318; }

.gp-bar__steps {
  border-top: 1px solid rgba(16, 24, 40, 0.08);
  padding-top: 6px;
}

.gp-bar__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* A phone: the bar stays compact so the invitation keeps most of the screen. */
@media (max-width: 640px) {
  .gp-bar {
    gap: 6px;
    padding: 8px 12px;
  }
  .gp-bar__row {
    gap: 6px;
  }
  .gp-bar__text {
    flex: 1 1 0;
    min-width: 0;
    font-size: 13px;
  }
  .gp-bar__choice,
  .gp-bar__notes-toggle {
    min-height: 36px;
    padding: 4px 10px;
    font-size: 13px;
  }
  .gp-bar__checks {
    max-height: 20vh;
  }
  .gp-bar__notes {
    max-height: 32vh;
  }
  .gp-bar__steps {
    padding-top: 2px;
  }
}
</style>
