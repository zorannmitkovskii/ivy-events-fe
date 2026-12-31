import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { usePersonalInvitation } from '@/composables/usePersonalInvitation';
import { rsvpService } from '@/services/rsvp.service';
import { useInvitationData } from '@/composables/useInvitationData';
import { useScrollReveal } from '@/composables/useScrollReveal';
import { useInvitationEditMode } from '@/composables/useInvitationEditMode';
import { useToast } from '@/composables/useToast';
import { getUnsyncedSnapshot } from '@/store/invitationDraft.store';
import { isAuthenticated } from '@/services/auth.service';
import { isVideoVisit } from '@/utils/videoVisit';
import { OUR_STORY_FIELD_CONFIG } from '@/config/ourStoryFieldConfig.js';
import { createInvitationState } from '@/composables/invitation/invitationState';
import { createInvitationSections } from '@/composables/invitation/useInvitationSections';
import { createInvitationLook, SHADOW_MAP, SPACING_MAP } from '@/composables/invitation/useInvitationLook';
import { createInvitationContent } from '@/composables/invitation/useInvitationContent';
import { createInvitationItems } from '@/composables/invitation/useInvitationItems';
import { createInvitationSave } from '@/composables/invitation/useInvitationSave';
import { createInvitationHistory } from '@/composables/invitation/useInvitationHistory';

export { SectionsNotLoadedError, isSectionsNotLoaded } from '@/composables/invitation/useInvitationSave';

/* ------------------------------------------------------------------ */
/*  Composable                                                        */
/* ------------------------------------------------------------------ */

/**
 * The one state of an open invitation — guest view, guest preview and
 * editor alike. TD-06 §9: this is the composition root. It creates the
 * shared state once and hands one context object to each part, in the
 * order their watchers and hooks were always registered:
 *
 *  - invitation/invitationState     — the refs and the config every part shares
 *  - invitation/useInvitationSections — the section list, visibility, layouts
 *  - invitation/useInvitationLook   — colours, fonts, entry, families, draft theme
 *  - invitation/useInvitationContent — the event's data, loading, photos, lists
 *  - invitation/useInvitationItems  — a new list entry, created when opened (TD-06 §4)
 *  - invitation/useInvitationSave   — autosave, local copies, "Save", leaving
 *  - invitation/useInvitationHistory — undo / redo
 *
 * The returned object is the same as before the split.
 */
export function useWeddingInvitation(preset) {
  /* ---- Core composables ------------------------------------------ */
  const { t, locale } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const { eventId, loading, error: eventReadError, localized, formatDate, formatDateFull, formatTime, fetchData } = useInvitationData();
  // INV-403: whether the event itself (/public/invitation-page) was read.
  // 'idle' — no event behind the page (a draft); 'failed' — it could not be
  // read, so the names, date, place and settings on screen are the design's
  // demo, not the event's, and must never be saved over it.
  const eventLoad = ref(eventId ? 'loading' : 'idle');

  const {
    isEditMode, activeModal, activeRootSection, editingItem,
    openModal, closeModal, closeAllModals, selectSection, refreshCallback,
    agenda, eventDetails, ourStory,
    handleAgendaSave, handleAgendaUpdate, handleAgendaDelete,
    handleEventDetailSave, handleEventDetailUpdate, handleEventDetailDelete,
    handleOurStorySave, handleOurStoryUpdate, handleOurStoryDelete,
    handleItemCreate, dropExamplesOf,
    loadEditData, fetchInvitationConfig, eventLang,
    dirty, changed, previewMode, markDirty, clearDirty, toggleSection, setupUnsavedGuard, staysOnPage,
    saveFullEvent, saving,
    onChange, adoptSavedIds, eventId: editEventId, setEditTracker, currentIdOf, rememberId,
    sectionLoad, failedSections, isSectionLoaded, whenSectionsSettled, retryFailedSections,
  } = useInvitationEditMode();

  const toast = useToast();

  // The context every part reads (later parts add to it).
  const ctx = {
    preset, t, locale, route, router, toast,
    eventId, loading, eventReadError, localized, formatDate, formatDateFull, formatTime, fetchData, eventLoad,
    isEditMode, activeModal, activeRootSection, editingItem,
    openModal, closeModal, closeAllModals, selectSection, refreshCallback,
    agenda, eventDetails, ourStory,
    handleAgendaSave, handleAgendaUpdate, handleAgendaDelete,
    handleEventDetailSave, handleEventDetailUpdate, handleEventDetailDelete,
    handleOurStorySave, handleOurStoryUpdate, handleOurStoryDelete,
    handleItemCreate, dropExamplesOf,
    loadEditData, fetchInvitationConfig, eventLang,
    dirty, changed, previewMode, markDirty, clearDirty, toggleSection, setupUnsavedGuard, staysOnPage,
    saveFullEvent, saving,
    onChange, adoptSavedIds, editEventId, setEditTracker, currentIdOf, rememberId,
    sectionLoad, failedSections, isSectionLoaded, whenSectionsSettled, retryFailedSections,
  };

  Object.assign(ctx, createInvitationState(ctx));
  Object.assign(ctx, createInvitationSections(ctx));
  Object.assign(ctx, createInvitationLook(ctx));
  Object.assign(ctx, createInvitationContent(ctx));
  Object.assign(ctx, createInvitationItems(ctx));
  Object.assign(ctx, createInvitationSave(ctx));
  Object.assign(ctx, createInvitationHistory(ctx));

  // INV-502 / INV-801: the save's teardown (it disposes the history too).
  onBeforeUnmount(() => ctx.teardown());

  const {
    rootRef, entryRef, editsOnPhone,
    isGuestVisit, showEntry, showAgenda, showOurStory, entryType, entryDesign, musicTrack, signLook, scratchDate,
    heroFamily, detailsFamily, scheduleFamily, storyFamily,
    rootBg, palette, fonts, buttonStyle, cardStyle, spacingPreset, rsvpConfig,
    config, backendData,
    SIDEBAR_SECTIONS, SECTION_LAYOUTS, editorSections,
    sectionVisibility, sectionLayouts, sectionOverrides,
    orderedSections, isSectionVisible, toggleVisibility, setLayout,
    sectionStatuses, sectionHasContent, setSectionShown, entryActive,
    onHeroFamilyChange, onDetailsFamilyChange, onScheduleFamilyChange, onStoryFamilyChange,
    colorFields, shadows, contrastCardBg, rootStyle,
    extractFontName, loadGoogleFont,
    onEntryChange, onMusicChange, onSignChange, onScratchDateChange, onColorsChange, onFontsChange,
    saveThemeToDraft, loadThemeFromDraft, resetToPreset,
    isPrivate, isDesignDemo, detailCards, shownDetails, heroEventData, photos, heroFile, ourStoryFiles, collageFiles,
    pickPhoto, removePhoto, restorePhoto, brokenPhoto,
    onHeroChange, basicsKnown, onInfoChange, onCompanyChange, onSchoolChange, onRsvpChange,
    onDetailsAdd, onDetailsEdit, onDetailsDelete,
    onAgendaAdd, onAgendaEdit, onAgendaDelete,
    onOurStoryAdd, onOurStoryEdit, onOurStoryDelete,
    refreshAllData,
    unsyncedFromBefore, autosave, saveStatus, saveError, lastSyncedAt, saveStatusDetail, unsavedPhotoCount, canEditInvitation,
    retrySave, onGlobalSave, authGateOpen, closeAuthGate, continueToAuth,
    resumeMode, resumeConflict, photosToReAdd, saveDraftAsNewEvent, keepDraftForLater, discardDraft,
    savedNotice, dismissSavedNotice, dismissPhotosNotice, flushBeforeLeaving,
    leavePrompt, saveAndLeave, discardAndLeave, stayInEditor, guardLeaving,
    leaveKeepingDraft, authInsteadOfLeaving,
    openGuestPreview, backToEditor, isDraftPreview,
    historyState, undoEdit, redoEdit, onHistoryRestored, forgetStyleHistory, editHistory,
    newItem, addListItem, changeListItem, closeListItem, deleteListItem, flushItemEdits,
    invitationLang, setInvitationLang,
  } = ctx;

  /* ================================================================ */
  /*  RSVP submit                                                     */
  /* ================================================================ */

  // The video goes to everybody: never one guest's invitation (TD-20).
  const personal = usePersonalInvitation(typeof route.query.g === 'string' && !isVideoVisit(route) ? route.query.g : '');
  if (!isEditMode.value) personal.load();

  /**
   * Sends a guest's RSVP. A failure is thrown, not swallowed: the form shows
   * it and keeps the answers. Swallowing it here was what made the form thank
   * a guest whose reply never arrived.
   */
  /** @param stay the invitation thanks the guest itself: no "received" page after it */
  async function onRsvpSubmit(payload, { stay = false } = {}) {
    if (!eventId) return;
    if (personal.invitedPeople.value.length) await personal.reply(payload, locale.value);
    else await rsvpService.submitRsvp(eventId, payload);
    if (stay) return;
    const names = payload.guests ? payload.guests.map(g => g.fullName) : [];
    router.push({
      name: 'RsvpSuccessSubmitPage',
      params: { lang: route.params.lang || 'mk' },
      query: { names: JSON.stringify(names) },
    });
  }

  /* ================================================================ */
  /*  Watchers                                                        */
  /* ================================================================ */

  // Between the editor and the guest preview (the same page) on a phone.
  watch(isEditMode, (editing) => {
    if (editsOnPhone()) showEntry.value = !editing;
  });

  // The entry overlay's section (useInvitationSections).
  ctx.watchEntrySection();

  // The editor's lists drawn into the invitation (useInvitationContent).
  ctx.watchEditorLists();

  /* ================================================================ */
  /*  Scroll reveal                                                   */
  /* ================================================================ */

  useScrollReveal(rootRef);

  /* ================================================================ */
  /*  onMounted                                                       */
  /* ================================================================ */

  onMounted(async () => {
    // INV-502: registered before anything is awaited, so an editor that
    // unmounts early removes it again; it asks only after a change.
    guardLeaving();
    // Load preset fonts
    const fontLinks = preset.fontUrls || [];
    fontLinks.forEach(href => {
      if (!document.querySelector(`link[href="${href}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        document.head.appendChild(link);
      }
    });

    await refreshAllData();

    // Always load theme (colors, fonts, families) — both view and edit mode
    // A version to approve brought its own look with it (AG-27).
    const invConfig = route.query.approval ? null : await fetchInvitationConfig();
    if (invConfig) loadThemeFromDraft(invConfig);
    else if (!editEventId.value && !eventId) {
      // No event behind this page: it is the visitor's own draft — in the
      // editor, or previewed as a guest will see it (INV-104).
      loadThemeFromDraft(null);
      if (!isEditMode.value) loadEditData();
    }

    if (isEditMode.value) {
      loadEditData();
      autosave.start();
      if (isAuthenticated() && editEventId.value) {
        const left = getUnsyncedSnapshot(editEventId.value);
        if (left) {
          unsyncedFromBefore.value = left;
          autosave.markLocal();
        }
      }
    }
  });

  /* ================================================================ */
  /*  Return                                                          */
  /* ================================================================ */

  return {
    // Template refs
    rootRef, entryRef,

    // State
    loading, config, palette, fonts, buttonStyle, cardStyle, spacingPreset, rsvpConfig,
    isGuestVisit, showEntry, entryActive, showAgenda, showOurStory, entryType, entryDesign, musicTrack, onMusicChange, signLook, onSignChange, scratchDate, onScratchDateChange, rootBg,
    heroFamily, detailsFamily, scheduleFamily, storyFamily,
    onHeroFamilyChange, onDetailsFamilyChange, onScheduleFamilyChange, onStoryFamilyChange,

    // Edit mode
    isEditMode, activeModal, activeRootSection, editingItem,
    openModal, closeModal, closeAllModals, selectSection,
    dirty, previewMode, markDirty, clearDirty, saving,
    saveStatus, saveError, saveStatusDetail, lastSyncedAt, retrySave,
    // TD-06 §10: false once the server refused an edit (403)
    canEditInvitation,
    // INV-104: account only at the final action; resuming after sign-in
    savedNotice, dismissSavedNotice,
    authGateOpen, closeAuthGate, continueToAuth, unsavedPhotoCount,
    resumeMode, resumeConflict, photosToReAdd, saveDraftAsNewEvent, keepDraftForLater, discardDraft, dismissPhotosNotice,
    openGuestPreview, backToEditor, isDraftPreview, flushBeforeLeaving,
    // INV-502: leaving with unsaved changes
    leavePrompt, saveAndLeave, discardAndLeave, stayInEditor,
    // FD-06a §4: a guest leaving the flow
    leaveKeepingDraft, authInsteadOfLeaving,
    // TD-06 §4: a new list entry, created when opened, saved by itself
    newItem, addListItem, changeListItem, closeListItem, deleteListItem, flushItemEdits,
    // TD-06 §7: the invitation's own language (not the screen's)
    invitationLang, setInvitationLang,
    // INV-801: undo / redo in this visit
    historyState, undoEdit, redoEdit, onHistoryRestored, forgetStyleHistory, editHistory,
    // The names/date/place are the user's own, not the design's demo (INV-102 stepper).
    basicsKnown,
    editEventId,
    isNewUnsaved: computed(() => isEditMode.value && !editEventId.value),

    // INV-402: empty / hidden sections, and sections that could not be read
    sectionHasContent, setSectionShown, sectionLoad, failedSections,
    // INV-403: the event itself could not be read; the photo slots
    eventLoad, photos, pickPhoto, removePhoto, restorePhoto, brokenPhoto,

    // Sections
    orderedSections, sectionVisibility, sectionLayouts, sectionOverrides,
    isSectionVisible, toggleVisibility, toggleSection,
    SIDEBAR_SECTIONS, SECTION_LAYOUTS, sectionStatuses, editorSections,

    // Data
    eventId, locale, isPrivate, isDesignDemo, detailCards, shownDetails, backendData,
    agenda, eventDetails, ourStory,
    heroEventData, heroFile, ourStoryFiles, collageFiles,

    // Style
    rootStyle, colorFields, shadows, contrastCardBg,
    PALETTE_PRESETS: preset.palettePresets,
    SHADOW_MAP, SPACING_MAP,

    // Handlers
    onEntryChange, onHeroChange, onInfoChange, onCompanyChange, onSchoolChange,
    onColorsChange, onFontsChange, onRsvpChange,
    onGlobalSave,
    onDetailsAdd, onDetailsEdit, onDetailsDelete,
    onAgendaAdd, onAgendaEdit, onAgendaDelete,
    onOurStoryAdd, onOurStoryEdit, onOurStoryDelete,
    onRsvpSubmit, invitedPeople: personal.invitedPeople, previousAnswers: personal.previousAnswers, linkState: personal.linkState,

    // Utilities
    t, formatDate, formatTime,
    extractFontName, loadGoogleFont,
    setLayout, markDirty,
    refreshAllData, resetToPreset,
    saveThemeToDraft, loadThemeFromDraft,

    // Edit-mode delegated handlers (for template wiring)
    handleAgendaSave, handleAgendaUpdate, handleAgendaDelete,
    handleEventDetailSave, handleEventDetailUpdate, handleEventDetailDelete,
    handleOurStorySave, handleOurStoryUpdate, handleOurStoryDelete,

    // OUR_STORY_FIELD_CONFIG reference (templates use preset.id to index)
    OUR_STORY_FIELD_CONFIG,
  };
}
