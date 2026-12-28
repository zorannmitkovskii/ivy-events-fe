<template>
  <div :class="['inv-layout', { 'inv-layout--split': editMode && isDesktop, 'inv-layout--guest': guestMode }]">
    <!-- INV-602: the guest preview's bar sits above the invitation, never in it -->
    <slot v-if="guestMode" name="toolbar" />
    <!-- Left: Invitation Preview -->
    <div
      ref="stageRef"
      class="inv-layout__preview"
      :class="{
        'inv-layout__preview--split': editMode && isDesktop,
        'inv-layout__preview--device': isConstrained || guestFrame.bezel,
        'inv-layout__preview--guest': guestMode,
        'inv-layout__preview--scaled': guestMode && guestFrame.scale < 1,
      }"
    >
      <!--
        Single slot position — never moves.
        CSS-only width constraint + device-frame look via wrapper.
        This avoids destroying/recreating slot DOM (which breaks
        IntersectionObserver, position:fixed elements, etc.).
      -->
      <div
        class="preview-frame"
        :class="{
          'preview-frame--edit': editMode && isDesktop,
          'preview-frame--constrained': isConstrained || guestFrame.bezel,
          ['preview-frame--' + previewMode]: isConstrained,
          'preview-frame--guest': guestMode,
        }"
        :style="frameStyle"
        :data-guest-device="guestMode ? guestDevice : undefined"
        :data-guest-scale="guestMode ? guestFrame.scale : undefined"
        @click="onPreviewClick"
      >
        <slot />
      </div>
    </div>

    <!-- Right: Edit Sidebar (desktop only, edit mode only) -->
    <EditSidebar
      v-if="editMode && isDesktop"
      :sections="sections"
      :active-section="activeSection"
      :preview-mode="previewMode"
      :section-visibility="sectionVisibility"
      :save-status="saveStatus"
      :save-status-detail="saveStatusDetail"
      :last-synced-at="lastSyncedAt"
      :history="history"
      :done-label="doneLabel"
      @undo="emit('undo')"
      @redo="emit('redo')"
      @preview-guest="emit('preview-guest')"
      @retry-save="emit('retry-save')"
      @open-section="emit('select-section', $event)"
      @back="emit('back')"
      @toggle-visibility="emit('toggle-visibility', $event)"
      @save="emit('save')"
      @set-preview="emit('set-preview', $event)"
    >
      <template v-if="$slots.stepper" #stepper>
        <slot name="stepper" />
      </template>
      <!-- Forward each section's content (the editor's #section-<key> slots) -->
      <template v-for="s in sections" :key="s.key" #[s.key]>
        <slot :name="'section-' + s.key" />
      </template>
    </EditSidebar>

    <!-- Mobile: floating edit controls + the list of sections in a sheet -->
    <template v-if="editMode && !isDesktop">
      <Teleport to="body">
        <!-- Save status (IVY-INV-301) — always in sight (TD-06 §4) -->
        <div v-if="!showMobilePicker" class="mobile-save-status">
          <SaveStatus
            :status="saveStatus"
            :detail="saveStatusDetail"
            :last-synced-at="lastSyncedAt"
            @retry="emit('retry-save')"
          />
        </div>

        <!-- INV-801: undo / redo, with the floating buttons -->
        <div
          v-if="history && !showMobilePicker"
          class="mobile-history mobile-history--raised"
        >
          <HistoryControls :state="history" compact @undo="emit('undo')" @redo="emit('redo')" />
        </div>

        <!-- Floating buttons (hidden while the sheet is open) -->
        <div v-if="!showMobilePicker" class="mobile-edit-controls">
          <button
            class="mobile-fab mobile-fab--preview"
            type="button"
            :aria-label="t('editSection.previewAsGuest')"
            data-testid="preview-as-guest"
            @click="emit('preview-guest')"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
          <button class="mobile-fab mobile-fab--save" type="button" :aria-label="doneLabel || t('editSection.done')" data-testid="editor-save" @click="emit('save')">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </button>
          <button
            ref="customizeRef"
            class="mobile-fab mobile-fab--edit"
            type="button"
            :aria-label="t('editSection.customize')"
            aria-haspopup="dialog"
            data-testid="mobile-customize"
            @click="openSheet('full')"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
              <path d="m15 5 4 4"/>
            </svg>
          </button>
        </div>

        <!-- TD-06 §5: the same list of sections as the sidebar, in one bottom
             sheet; every section opens and is edited in it. Two heights: full
             screen, and half of it with the invitation in sight above. -->
        <Transition name="mobile-sheet">
          <div
            v-if="showMobilePicker"
            class="mobile-sheet-overlay"
            :class="{ 'mobile-sheet-overlay--half': sheetHeight === 'half' }"
            @mousedown.self="closeSheet"
          >
            <!-- INV-503: a dialog — focus starts in it, Escape closes the open
                 section first, then the sheet; focus returns to "Customize".
                 At full height it is modal (Tab stays in it, the page does not
                 scroll); at half height the invitation above can be scrolled
                 and tapped. -->
            <div
              ref="sheetRef"
              class="mobile-sheet"
              :class="['mobile-sheet--' + sheetHeight, { 'mobile-sheet--dragging': drag.active }]"
              role="dialog"
              :aria-modal="sheetHeight === 'full' ? 'true' : 'false'"
              :aria-labelledby="SHEET_TITLE_ID"
              :data-sheet-height="sheetHeight"
              :style="drag.offset ? { transform: `translateY(${drag.offset}px)` } : null"
              data-testid="mobile-sheet"
              @keydown="onSheetKeydown"
            >
              <!-- The grip: tap (or Enter) switches the height; drag it down to
                   lower the sheet, further down to close it; up for full screen. -->
              <div class="mobile-sheet__grip" @pointerdown="onDragStart">
                <button
                  type="button"
                  class="mobile-sheet__handle"
                  data-testid="sheet-handle"
                  :aria-label="sheetHeight === 'full' ? t('editSection.sheet.collapse') : t('editSection.sheet.expand')"
                  :title="t('editSection.sheet.dragHint')"
                  @click="onHandleClick"
                >
                  <span class="mobile-sheet__handle-bar" aria-hidden="true"></span>
                </button>
              </div>
              <div class="mobile-sheet__header" @pointerdown="onDragStart">
                <h2 :id="SHEET_TITLE_ID" class="mobile-sheet__title">{{ t('editSection.customize') }}</h2>
                <HistoryControls v-if="history" class="mobile-sheet__history" :state="history" compact @undo="emit('undo')" @redo="emit('redo')" />
                <button ref="sheetCloseRef" type="button" class="mobile-sheet__close" :aria-label="t('common.close')" @click="closeSheet">&times;</button>
              </div>
              <div class="mobile-sheet__status">
                <SaveStatus
                  :status="saveStatus"
                  :detail="saveStatusDetail"
                  :last-synced-at="lastSyncedAt"
                  @retry="emit('retry-save')"
                />
              </div>
              <div v-if="$slots.stepper" class="mobile-sheet__steps">
                <slot name="stepper" />
              </div>
              <div class="mobile-sheet__body" data-testid="mobile-sheet-panel">
                <SectionList
                  :sections="sections"
                  :active-section="activeSection"
                  :section-visibility="sectionVisibility"
                  id-prefix="mobile-sheet"
                  test-id="mobile-section-list"
                  @open="emit('select-section', $event)"
                  @back="emit('back')"
                  @toggle-visibility="emit('toggle-visibility', $event)"
                >
                  <template v-for="s in sections" :key="s.key" #[s.key]>
                    <slot :name="'section-' + s.key" />
                  </template>
                </SectionList>
              </div>
              <!-- INV-501: Preview is one of the basic tasks — here too, before Done -->
              <div class="mobile-sheet__footer">
                <button
                  type="button"
                  class="mobile-sheet__preview"
                  data-testid="sheet-preview-as-guest"
                  @click="closeSheet(); emit('preview-guest')"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                  {{ t('editSection.previewAsGuest') }}
                </button>
                <button type="button" class="mobile-sheet__save" data-testid="sheet-done" @click="emit('save'); closeSheet()">
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  {{ doneLabel || t('editSection.done') }}
                </button>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>
    </template>

    <!-- INV-801: what undo / redo just did (one region for sidebar, bar and sheet) -->
    <div v-if="editMode && history" class="inv-layout__sr-only" role="status" aria-live="polite" data-testid="history-status">{{ history.announcement }}</div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from "vue";
import { focusInfoField } from "@/utils/creationSteps";
import { useI18n } from "vue-i18n";
import { useMediaQuery } from "@/composables/useMediaQuery";
import { EDITOR_DESKTOP_QUERY } from "@/composables/editorBreakpoint";
import EditSidebar from "@/components/invitations/shared/EditSidebar.vue";
import HistoryControls from "@/components/invitations/shared/HistoryControls.vue";
import SaveStatus from "@/components/invitations/shared/SaveStatus.vue";
import SectionList from "@/components/invitations/editor/SectionList.vue";
import { trapTab, focusIsLost } from "@/utils/focusTrap";

const { t } = useI18n();

const PREVIEW_WIDTHS = { mobile: 375, tablet: 768 };

const props = defineProps({
  editMode: {
    type: Boolean,
    default: false,
  },
  sections: {
    type: Array,
    default: () => [],
  },
  activeSection: {
    type: String,
    default: null,
  },
  dirty: {
    type: Boolean,
    default: false,
  },
  previewMode: {
    type: String,
    default: 'desktop',
  },
  sectionVisibility: {
    type: Object,
    default: () => ({}),
  },
  saveStatus: { type: String, default: 'idle' },
  saveStatusDetail: { type: String, default: null },
  lastSyncedAt: { type: Date, default: null },
  // { field, n } — the stepper asks for an Info field to be fixed (INV-102).
  infoFocus: { type: Object, default: null },
  /** What the main button does here, in words. */
  doneLabel: { type: String, default: '' },
  // INV-602: the guest preview's view — 'mobile' | 'desktop'; null = none
  // (the editor, a guest's own visit, the catalogue's embedded preview).
  guestDevice: { type: String, default: null },
  // INV-801: { canUndo, canRedo, undoWhat, redoWhat, announcement } — null: none.
  history: { type: Object, default: null },
});

const emit = defineEmits(["back", "toggle-visibility", "save", "set-preview", "select-section", "retry-save", "preview-guest", "undo", "redo"]);

const isDesktop = useMediaQuery(EDITOR_DESKTOP_QUERY);
const showMobilePicker = ref(false);

/* ---- The phone's bottom sheet (TD-06 §5) --------------------------- */
// 'full': the whole screen, for editing; 'half': the invitation in sight above.
const sheetHeight = ref('full');

function openSheet(height = 'full') {
  sheetHeight.value = height;
  showMobilePicker.value = true;
}

function closeSheet() {
  showMobilePicker.value = false;
}

/**
 * Opens a section asked for from outside the list (the "Edit entry" button on
 * the entry overlay, a note of the guest preview). On a phone the sheet opens
 * at it. With `focus`, the keyboard lands on the open section.
 */
function requestSection(key, { focus = false, height = 'full' } = {}) {
  if (!props.editMode || !props.sections.some((s) => s.key === key)) return;
  if (props.activeSection !== key) emit('select-section', key);
  if (!isDesktop.value && !showMobilePicker.value) openSheet(height);
  if (focus) {
    nextTick(() => nextTick(() => document.querySelector(`[data-open-section="${key}"] [data-testid="section-back"]`)?.focus()));
  }
}

defineExpose({ requestSection });

const isConstrained = computed(() =>
  props.editMode && props.previewMode !== 'desktop'
);

const targetWidth = computed(() =>
  PREVIEW_WIDTHS[props.previewMode] || 0
);

/* ---- The guest preview's phone / computer view (INV-602) ---------- */
// The invitation is drawn by this same page (its own data, unsaved photos
// included) in a frame of the device's width; the frame is its own scroll
// box, so the bar above stays and the entry overlay stays inside it. The
// invitation's root is a size container, so the design's container queries
// answer to the frame, not to the browser window.
const GUEST_WIDTHS = { mobile: 390, desktop: 1280 };
const GUEST_DESKTOP_MAX_HEIGHT = 900;
// The phone drawn on a wider screen: its 12px bezel on both sides, and room
// around it; below that the phone view is the screen itself.
const BEZEL = 12;
const GUEST_BEZEL_MIN = GUEST_WIDTHS.mobile + 2 * BEZEL + 32;
const STAGE_PADDING = 24;
const MIN_FRAME_HEIGHT = 200;

const guestMode = computed(() => !props.editMode && !!props.guestDevice);
const stageRef = ref(null);
const stage = ref({ width: 0, height: 0 });
let stageObserver = null;

function measureStage() {
  const el = stageRef.value;
  if (!el) return;
  stage.value = { width: el.clientWidth, height: el.clientHeight };
}

onMounted(() => {
  measureStage();
  if (typeof ResizeObserver !== 'undefined' && stageRef.value) {
    stageObserver = new ResizeObserver(measureStage);
    stageObserver.observe(stageRef.value);
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', measureStage);
  }
});

onBeforeUnmount(() => {
  stageObserver?.disconnect();
  if (typeof window !== 'undefined') window.removeEventListener('resize', measureStage);
});

watch(guestMode, () => nextTick(measureStage));

const guestFrame = computed(() => {
  const { width, height } = stage.value;
  if (!guestMode.value || !width || !height) return { bezel: false, scale: 1, style: {} };
  if (props.guestDevice === 'mobile') {
    if (width >= GUEST_BEZEL_MIN) {
      const frameHeight = Math.max(height - 2 * STAGE_PADDING, MIN_FRAME_HEIGHT);
      return { bezel: true, scale: 1, style: { width: GUEST_WIDTHS.mobile + 2 * BEZEL + 'px', height: frameHeight + 'px', maxHeight: 'none' } };
    }
    return { bezel: false, scale: 1, style: { width: width + 'px', height: height + 'px' } };
  }
  if (width >= GUEST_WIDTHS.desktop) {
    return { bezel: false, scale: 1, style: { width: width + 'px', height: height + 'px' } };
  }
  // A computer's width on a narrower screen: drawn at 1280px, scaled to fit —
  // no taller than a computer's screen (a phone's tall stage would make a
  // screen no computer has, and the design's full-screen parts would not fill it).
  const scale = Math.floor((width / GUEST_WIDTHS.desktop) * 1000) / 1000;
  return {
    bezel: false,
    scale,
    style: {
      width: GUEST_WIDTHS.desktop + 'px',
      height: Math.round(Math.min(height / scale, GUEST_DESKTOP_MAX_HEIGHT)) + 'px',
      transform: `scale(${scale})`,
      transformOrigin: 'top left',
    },
  };
});

const frameStyle = computed(() => {
  if (guestMode.value) return guestFrame.value.style;
  if (!isConstrained.value) return {};
  return { width: targetWidth.value + 'px' };
});

// The stepper (or the guest preview) sent somebody to an Info field: the Info
// section (the design: "Изглед"), then the field — in the sheet on a phone.
watch(() => props.infoFocus, async (request) => {
  if (!request?.field) return;
  const key = request.field === 'design' ? 'look' : 'info';
  if (props.activeSection !== key) emit('select-section', key);
  if (!isDesktop.value && !showMobilePicker.value) openSheet('full');
  await nextTick();
  await nextTick();
  focusInfoField(request.field);
});

// A section opened from elsewhere (the invitation, the stepper) shows in the
// sheet on a phone.
watch(() => props.activeSection, (key) => {
  if (key && !isDesktop.value && !showMobilePicker.value) openSheet('full');
});

/* ---- The sheet as a dialog (INV-503) ---- */
const SHEET_TITLE_ID = 'mobile-sheet-title';
const sheetRef = ref(null);
const sheetCloseRef = ref(null);
const customizeRef = ref(null);
function onSheetKeydown(e) {
  if (e.key === 'Escape' && !e.defaultPrevented) {
    e.preventDefault();
    if (props.activeSection) emit('back');
    else closeSheet();
    return;
  }
  // Modal only at full height; at half height the invitation is in reach.
  if (sheetHeight.value === 'full') trapTab(e, sheetRef.value);
}

/* ---- Height: the handle, and dragging the sheet down / up ----------- */
// How far (px) the finger has to travel to change the height or close.
const DRAG_STEP = 60;
const DRAG_SLOP = 6;
const drag = ref({ active: false, offset: 0 });
let dragStart = null;
let suppressHandleClick = false;

function onHandleClick() {
  if (suppressHandleClick) {
    suppressHandleClick = false;
    return;
  }
  sheetHeight.value = sheetHeight.value === 'full' ? 'half' : 'full';
}

function onDragStart(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  // The header's own buttons (undo, close) stay buttons; the handle drags.
  const control = e.target.closest?.('button, a, input, select, textarea');
  if (control && !control.classList.contains('mobile-sheet__handle')) return;
  dragStart = { y: e.clientY, id: e.pointerId, moved: false };
  suppressHandleClick = false;
  drag.value = { active: true, offset: 0 };
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragEnd);
  window.addEventListener('pointercancel', onDragCancel);
}

function onDragMove(e) {
  if (!dragStart || e.pointerId !== dragStart.id) return;
  const dy = e.clientY - dragStart.y;
  if (Math.abs(dy) > DRAG_SLOP) dragStart.moved = true;
  // The sheet follows the finger down; up only changes the height on release.
  drag.value = { active: true, offset: Math.max(0, dy) };
  if (dragStart.moved) e.preventDefault?.();
}

function stopDrag() {
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  window.removeEventListener('pointercancel', onDragCancel);
  dragStart = null;
  drag.value = { active: false, offset: 0 };
}

function onDragEnd(e) {
  if (!dragStart || e.pointerId !== dragStart.id) return;
  const dy = e.clientY - dragStart.y;
  const moved = dragStart.moved;
  const sheetPx = sheetRef.value?.getBoundingClientRect?.().height || 0;
  stopDrag();
  if (!moved) return;
  // A drag is not a tap: the handle's click that follows is not a toggle.
  suppressHandleClick = true;
  setTimeout(() => { suppressHandleClick = false; }, 400);
  if (dy >= DRAG_STEP) {
    // Full: down to half, or closed when pulled past most of the sheet.
    if (sheetHeight.value === 'full' && dy < sheetPx * 0.6) sheetHeight.value = 'half';
    else closeSheet();
  } else if (dy <= -DRAG_STEP) {
    sheetHeight.value = 'full';
  }
}

function onDragCancel() {
  stopDrag();
}

/* ---- The page under the sheet scrolls only while the sheet is lower ---- */
const SCROLL_LOCK_CLASS = 'ivy-sheet-scroll-lock';
function setScrollLock(on) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle(SCROLL_LOCK_CLASS, on);
}

watch(
  () => showMobilePicker.value && sheetHeight.value === 'full' && props.editMode && !isDesktop.value,
  (locked) => setScrollLock(locked),
  { immediate: true },
);

onBeforeUnmount(() => {
  stopDrag();
  setScrollLock(false);
});

// Back to "Customize" when nothing else took the focus (a section's dialog
// opened from the sheet takes it itself).
function focusCustomize() {
  nextTick(() => {
    // Focus left in a sheet or dialog that is still fading out counts as lost.
    const leaving = document.activeElement?.closest?.('.mobile-sheet-overlay, .ivy-overlay');
    if (focusIsLost() || leaving) customizeRef.value?.focus();
  });
}

watch(showMobilePicker, (open) => {
  if (open) {
    // An open section: its way back; else the sheet's close button.
    nextTick(() => {
      const back = props.activeSection && sheetRef.value?.querySelector('[data-testid="section-back"]');
      (back || sheetCloseRef.value)?.focus();
    });
    return;
  }
  focusCustomize();
});

/**
 * A tap on the invitation opens its section (TD-06 §5). A photo of the story
 * opens the story's photos where the design lists them. On a phone the sheet
 * opens at half height on it, the invitation still in sight above — also
 * when that section was already the open one.
 */
function onPreviewClick(e) {
  if (!props.editMode) return;
  const sectionEl = e.target.closest('[data-edit-section]');
  if (!sectionEl) return;
  let key = sectionEl.dataset.editSection;
  if (
    key === 'ourStoryList'
    && e.target.closest('img, picture, [data-story-photo]')
    && props.sections.some((s) => s.key === 'ourStoryImages')
  ) key = 'ourStoryImages';
  if (!isDesktop.value && !showMobilePicker.value) openSheet('half');
  emit('select-section', key);
}
</script>

<style scoped>
.inv-layout--split {
  display: grid;
  /* Wide enough for a label and a whole date in the panels. */
  grid-template-columns: minmax(0, 1fr) clamp(400px, 30%, 440px);
  min-height: 100vh;
}

.inv-layout__preview--split {
  overflow-y: auto;
  height: 100vh;
}

/* When a device preview is active, center the frame on a gray background */
.inv-layout__preview--device {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 24px 16px;
  background: var(--line);
}

/* In split edit mode, contain fixed-positioned children (entry overlays)
   so they stay within the preview column and don't cover the sidebar */
.preview-frame--edit {
  position: relative;
  transform: translateZ(0);
  height: 100%;
}

/* Preview frame — always wraps the slot */
.preview-frame--constrained {
  position: relative;
  border: 12px solid var(--ink);
  border-radius: 36px;
  overflow: hidden;
  background: #fff;
  box-shadow:
    0 25px 60px -12px rgba(0, 0, 0, 0.25),
    inset 0 0 0 2px var(--ink-2);
  flex-shrink: 0;
  max-height: calc(100vh - 140px);
  overflow-y: auto;
  /* contain fixed-positioned children (e.g. entry overlays) */
  transform: translateZ(0);
}

.preview-frame--tablet {
  border-width: 10px;
  border-radius: 24px;
}

/* INV-602: the guest preview — its bar on top, the invitation in a frame of
   the chosen device's width below it (the frame scrolls, not the page). */
.inv-layout--guest {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

.inv-layout__preview--guest {
  position: relative;
  flex: 1 1 auto;
  /* the preview's bar above it; its bottom bar on a phone after it */
  order: 1;
  min-height: 0;
  overflow: hidden;
}

/* the computer view scaled down: the rest of the stage is not the invitation */
.inv-layout__preview--scaled {
  background: var(--line);
}

.inv-layout__preview--guest.inv-layout__preview--device {
  padding: 24px 16px;
}

.preview-frame--guest {
  position: relative;
  overflow-x: hidden;
  overflow-y: auto;
  /* contain fixed-positioned children (the entry overlay) in the frame */
  transform: translateZ(0);
  background: #fff;
}

.preview-frame--guest.preview-frame--constrained {
  overflow-x: hidden;
}
</style>

<!-- Unscoped styles for Teleported mobile controls -->
<style>
/* Floating action buttons */
.mobile-save-status {
  position: fixed;
  left: 16px;
  right: 88px;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  z-index: 8999;
  padding: 8px 12px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
}

.mobile-save-status--idle {
  padding: 0;
  box-shadow: none;
  background: transparent;
  pointer-events: none;
}

/* INV-801: undo / redo on the phone — bottom left, above the save status */
.mobile-history {
  position: fixed;
  left: 16px;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  z-index: 9000;
  padding: 4px;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
}

.mobile-history--raised {
  bottom: calc(84px + env(safe-area-inset-bottom, 0px));
}

.mobile-sheet__history {
  margin-left: auto;
  margin-right: 8px;
}

.mobile-edit-controls {
  position: fixed;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  right: calc(20px + env(safe-area-inset-right, 0px));
  z-index: 9000;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mobile-fab {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  transition: transform 0.15s, box-shadow 0.15s;
}

.mobile-fab:hover {
  transform: scale(1.08);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
}

.mobile-fab--preview {
  background: #fff;
  color: var(--ink-2, #344054);
}

.mobile-fab--edit {
  background: var(--ink);
  color: #fff;
}

.mobile-fab--save {
  background: #059669;
  color: #fff;
}

/* Bottom sheet overlay */
.mobile-sheet-overlay {
  position: fixed;
  inset: 0;
  z-index: 9500;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

/* Half height: the invitation above stays in sight, and can be scrolled and
   tapped (a tap opens that section in the sheet). */
.mobile-sheet-overlay--half {
  background: transparent;
  pointer-events: none;
}

.mobile-sheet-overlay--half .mobile-sheet {
  pointer-events: auto;
  box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.18);
}

.mobile-sheet {
  box-sizing: border-box;
  width: 100%;
  max-width: 500px;
  background: #fff;
  border-radius: 20px 20px 0 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transition: height 0.25s ease, transform 0.2s ease;
  padding-left: env(safe-area-inset-left, 0px);
  padding-right: env(safe-area-inset-right, 0px);
}

.mobile-sheet--full {
  height: calc(100vh - env(safe-area-inset-top, 0px));
  height: calc(100dvh - env(safe-area-inset-top, 0px));
}

.mobile-sheet--half {
  height: 50vh;
  height: 50dvh;
  min-height: 300px;
}

.mobile-sheet--dragging {
  transition: none;
}

.mobile-sheet__grip {
  flex: 0 0 auto;
  display: flex;
  justify-content: center;
  padding-top: 6px;
  touch-action: none;
  cursor: grab;
}

.mobile-sheet__handle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 12px;
  background: transparent;
  cursor: grab;
  touch-action: none;
}

.mobile-sheet__handle-bar {
  display: block;
  width: 40px;
  height: 5px;
  border-radius: 3px;
  background: var(--line-2, #d0d5dd);
}

.mobile-sheet__handle:focus-visible {
  outline: 3px solid var(--moss, #5e7f58);
  outline-offset: 2px;
}

/* Only while the sheet covers the whole screen (TD-06 §5). */
html.ivy-sheet-scroll-lock,
html.ivy-sheet-scroll-lock body {
  overflow: hidden;
}

.mobile-sheet__header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  padding: 4px 20px 12px;
  touch-action: none;
  border-bottom: 1px solid var(--line);
}

.mobile-sheet__title {
  margin: 0;
  font-family: inherit;
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
}

.mobile-sheet__close {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: var(--sunken);
  border-radius: 50%;
  font-size: 18px;
  color: var(--ink-3);
  cursor: pointer;
}

.mobile-sheet__status {
  flex: 0 0 auto;
  padding: 8px 20px;
  border-bottom: 1px solid var(--line);
}

.mobile-sheet__steps {
  flex: 0 0 auto;
  padding: 8px 12px 4px;
  border-bottom: 1px solid var(--line);
}

.inv-layout__sr-only {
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

.mobile-sheet__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px 0;
}

.mobile-sheet__footer {
  flex: 0 0 auto;
  display: flex;
  gap: 8px;
  padding: 12px 20px calc(16px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--line);
}

.mobile-sheet__footer > * {
  flex: 1 1 0;
  min-width: 0;
}

.mobile-sheet__preview {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 13px 10px;
  border: 1px solid var(--line-2);
  border-radius: 12px;
  background: #fff;
  color: var(--ink-2);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.mobile-sheet__save {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px;
  border: none;
  border-radius: 12px;
  background: #059669;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  transition: background 0.15s;
}

.mobile-sheet__save:hover {
  background: #047857;
}

/* Sheet transition */
.mobile-sheet-enter-active,
.mobile-sheet-leave-active {
  transition: opacity 0.25s ease;
}

.mobile-sheet-enter-active .mobile-sheet,
.mobile-sheet-leave-active .mobile-sheet {
  transition: transform 0.25s ease;
}

.mobile-sheet-enter-from,
.mobile-sheet-leave-to {
  opacity: 0;
}

.mobile-sheet-enter-from .mobile-sheet,
.mobile-sheet-leave-to .mobile-sheet {
  transform: translateY(100%);
}
</style>
