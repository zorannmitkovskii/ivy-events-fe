import { ref, computed, nextTick } from 'vue';
import { createEditHistory } from '@/composables/useEditHistory';

/**
 * Undo / redo in this visit (TD-06 §9, INV-801). Created after the save
 * (useInvitationSave): a restored step is saved like any other change.
 *
 * @param ctx the invitation's shared context (useWeddingInvitation)
 */
export function createInvitationHistory(ctx) {
  const {
    t, eventLoad, isEditMode, markDirty, isSectionLoaded, setEditTracker,
    agenda, eventDetails, ourStory,
    config, rootBg, palette, fonts, buttonStyle, cardStyle, spacingPreset, rsvpConfig,
    entryType, entryDesign, musicTrack, signLook, scratchDate, heroFamily, detailsFamily, scheduleFamily, storyFamily,
    sectionOrder, sectionVisibility, sectionLayouts,
    extractFontName, loadGoogleFont,
    autosave, serverBacked, entriesField,
  } = ctx;

  /* ================================================================ */
  /*  Undo / redo in this visit (INV-801)                             */
  /* ================================================================ */
  //
  // What can be undone — each a field of the history (useEditHistory): the
  // names, the date and time, the zone, the place, the RSVP settings, which
  // sections show, the layout (order, layouts, section styles), the colours,
  // the fonts, the opening animation, and the entries of details, programme
  // and story. Not photos: a picked photo, an upload in progress and what the
  // server stored stay as they are (the slots have their own remove/restore).
  //
  // Undo is not a saved version. It writes the earlier values back and they
  // are saved like any other change: the device copy at once, an existing
  // event with the next save. The lists of an existing event (programme,
  // details, story) are saved item by item (TD-06 О4), so undo / redo of a
  // list sends the difference as item requests; the save waits for them, and
  // the status says "Saving…" until the server confirms all of it.

  const pickFrom = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k] ?? null]));
  const replaceIn = (obj, value) => {
    Object.keys(obj).forEach((k) => { if (!(k in value)) delete obj[k]; });
    Object.assign(obj, value);
  };
  const WHEN_FIELDS = ['weddingDateTime', 'weddingDate', 'weddingTime'];
  const PLACE_FIELDS = ['venue', 'location', 'locationLat', 'locationLng', 'locationMapUrl', 'heroMapUrl'];

  const HISTORY_FIELDS = {
    names:    { read: () => pickFrom(config, ['brideName', 'groomName']), write: (v) => Object.assign(config, v) },
    when:     { read: () => pickFrom(config, WHEN_FIELDS), write: (v) => Object.assign(config, v) },
    timezone: { read: () => config.eventTimezone, write: (v) => { config.eventTimezone = v; } },
    place:    { read: () => pickFrom(config, PLACE_FIELDS), write: (v) => Object.assign(config, v) },
    company:  { read: () => config.companyInfo, write: (v) => { config.companyInfo = v; } },
    age:      { read: () => config.celebratedAge, write: (v) => { config.celebratedAge = v; } },
    school:   { read: () => config.schoolInfo, write: (v) => { config.schoolInfo = v; } },
    rsvp:     { read: () => rsvpConfig, write: (v) => replaceIn(rsvpConfig, v) },
    visibility: { read: () => sectionVisibility.value, write: (v) => { sectionVisibility.value = v; } },
    layout: {
      read: () => ({
        order: sectionOrder.value,
        layouts: sectionLayouts,
        families: { hero: heroFamily.value, details: detailsFamily.value, schedule: scheduleFamily.value, story: storyFamily.value },
      }),
      write: (v) => {
        sectionOrder.value = v.order;
        replaceIn(sectionLayouts, v.layouts || {});
        heroFamily.value = v.families.hero;
        detailsFamily.value = v.families.details;
        scheduleFamily.value = v.families.schedule;
        storyFamily.value = v.families.story;
      },
    },
    colors: {
      read: () => ({ rootBg: rootBg.value, palette, buttonStyle, cardStyle, spacingPreset: spacingPreset.value }),
      write: (v) => {
        rootBg.value = v.rootBg;
        replaceIn(palette, v.palette);
        replaceIn(buttonStyle, v.buttonStyle);
        replaceIn(cardStyle, v.cardStyle);
        spacingPreset.value = v.spacingPreset;
      },
    },
    fonts: {
      read: () => fonts,
      write: (v) => {
        replaceIn(fonts, v);
        loadGoogleFont(extractFontName(fonts.heading || ''));
        loadGoogleFont(extractFontName(fonts.body || ''));
      },
    },
    entry: {
      read: () => ({ type: entryType.value, design: entryDesign.value }),
      write: (v) => { entryType.value = v.type; entryDesign.value = v.design; },
    },
    music: { read: () => musicTrack.value, write: (v) => { musicTrack.value = v || ''; } },
    sign: { read: () => signLook.value, write: (v) => { signLook.value = v || ''; } },
    scratchDate: { read: () => scratchDate.value, write: (v) => { scratchDate.value = v === true; } },
    details: entriesField('eventDetails', eventDetails.items),
    agenda:  entriesField('agenda', agenda.items),
    ourStory: entriesField('ourStory', ourStory.items),
  };

  // What a step is called ("Undo: Programme"): its most specific field.
  const HISTORY_LABELS = {
    names: 'editSection.history.what.names',
    when: 'editSection.history.what.when',
    timezone: 'editSection.history.what.timezone',
    place: 'editSection.history.what.place',
    company: 'editSection.controls.company',
    age: 'editSection.celebratedAge.label',
    school: 'editSection.controls.school',
    details: 'editSection.controls.details',
    agenda: 'editSection.controls.agendaList',
    ourStory: 'editSection.controls.ourStoryList',
    rsvp: 'editSection.controls.rsvp',
    entry: 'editSection.controls.entry',
    music: 'music.title',
    sign: 'sign.title',
    scratchDate: 'editSection.scratchDate.label',
    colors: 'editSection.controls.colors',
    fonts: 'editSection.controls.fonts',
    layout: 'editSection.history.what.layout',
    visibility: 'editSection.history.what.visibility',
  };
  const HISTORY_PRIORITY = Object.keys(HISTORY_LABELS);
  const SECTION_OF_FIELD = { details: 'eventDetails', agenda: 'agenda', ourStory: 'ourStory' };
  const EVENT_FIELDS = new Set(['names', 'when', 'timezone', 'place', 'company', 'age', 'school', 'rsvp', 'visibility']);

  function historyWhat(step) {
    if (!step) return '';
    const key = HISTORY_PRIORITY.find((k) => step.keys.includes(k)) || step.keys[0];
    return t(HISTORY_LABELS[key]);
  }

  const historyAnnouncement = ref('');
  const historyListeners = new Set();
  /** Called after undo / redo wrote values back (the page resets its own view of them). */
  function onHistoryRestored(fn) {
    historyListeners.add(fn);
    return () => historyListeners.delete(fn);
  }

  const editHistory = createEditHistory({
    fields: HISTORY_FIELDS,
    // Never written back over what could not be read (INV-402 / INV-403):
    // the next save would then replace the stored content with it.
    isRestorable: (key) => {
      if (SECTION_OF_FIELD[key]) return isSectionLoaded(SECTION_OF_FIELD[key]);
      if (EVENT_FIELDS.has(key)) return eventLoad.value !== 'failed';
      return true;
    },
    onRestored: (step, direction) => {
      // A change like any other: unsaved until a save confirms it — never
      // shown as saved because it matches an earlier state.
      markDirty();
      if (serverBacked()) autosave.flush();
      const text = t(direction === 'undo' ? 'editSection.history.undone' : 'editSection.history.redone', { what: historyWhat(step) });
      historyAnnouncement.value = '';
      nextTick(() => { historyAnnouncement.value = text; });
      historyListeners.forEach((fn) => {
        try { fn(step, direction); } catch (e) { console.warn('[history] listener failed', e); }
      });
    },
  });
  setEditTracker(editHistory);
  editHistory.start();

  const historyState = computed(() => ({
    canUndo: editHistory.canUndo.value,
    canRedo: editHistory.canRedo.value,
    undoWhat: historyWhat(editHistory.nextUndo.value),
    redoWhat: historyWhat(editHistory.nextRedo.value),
    announcement: historyAnnouncement.value,
  }));

  function undoEdit() {
    return isEditMode.value ? editHistory.undo() : null;
  }
  function redoEdit() {
    return isEditMode.value ? editHistory.redo() : null;
  }

  /**
   * Another design (INV-203): its look replaces the style, so steps about the
   * style no longer apply. Content steps (names, entries, RSVP…) stay.
   */
  function forgetStyleHistory() {
    editHistory.forget(['colors', 'fonts', 'entry', 'layout', 'visibility']);
  }

  return {
    historyState, undoEdit, redoEdit, onHistoryRestored, forgetStyleHistory, editHistory,
  };
}
