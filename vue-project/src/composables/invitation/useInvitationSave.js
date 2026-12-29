import { ref, reactive, computed, watch } from 'vue';
import {
  setDraftFullPayload,
  getDraftClientRequestId,
  clearDraft,
  saveUnsyncedSnapshot,
  clearUnsyncedSnapshot,
  setDraftPendingFiles, markDraftCreateSent, renewDraftClientRequestId, replaceDraftItems, generateLocalId,
} from '@/store/invitationDraft.store';
import { createAutosave, SAVE_STATUS } from '@/composables/useAutosave';
import { isAuthenticated } from '@/services/auth.service';
import { currentAccount, isClaimedKeyError, RESUME_CONFLICT } from '@/composables/useDraftSync';
import { onboardingStore, putInvitationFirst } from '@/store/onboarding.store';
import { landingAfterAuth } from '@/router/landing';
import { buildEventFullPayload } from '@/utils/buildEventFullPayload';
import { agendaApi } from '@/services/agenda.service.js';
import { eventDetailsService } from '@/services/eventDetails.service.js';
import { ourStoryApi } from '@/services/ourStory.service.js';
import { eventsService } from '@/services/events.service';
import { discardLocalDraft } from '@/utils/creationDraft';
import { startLoading, stopLoading } from '@/store/loading.store';
import { withoutUnsavedExamples } from '@/utils/creationSteps';
import { invitationPageKey } from '@/utils/invitationPageKey';

/**
 * INV-402: a save held back because a section of an existing event could not
 * be read — sending it would replace the stored entries with an empty list.
 */
export class SectionsNotLoadedError extends Error {
  constructor(sections) {
    super(`Sections not loaded: ${sections.join(', ')}`);
    this.name = 'SectionsNotLoadedError';
    this.sections = [...sections];
  }
}

export function isSectionsNotLoaded(err) {
  return err?.name === 'SectionsNotLoadedError';
}

/**
 * Saving the invitation (TD-06 §9): autosave, the local copies, the
 * explicit "Save", the item requests of undo / redo, leaving with unsaved
 * changes, and the account asked for at the final action.
 *
 * @param ctx the invitation's shared context (useWeddingInvitation)
 */
export function createInvitationSave(ctx) {
  const {
    t, locale, route, router, preset, toast, eventLoad,
    isEditMode, clearDirty, changed, onChange, adoptSavedIds, saveFullEvent, editEventId,
    whenSectionsSettled, failedSections, retryFailedSections, setupUnsavedGuard,
    currentIdOf, rememberId, fetchInvitationConfig, loadEditData,
    agenda, eventDetails, ourStory,
    config, rootBg, palette, fonts, buttonStyle, cardStyle, spacingPreset, rsvpConfig,
    entryType, entryDesign, musicTrack, signLook, scratchDate, heroFamily, detailsFamily, scheduleFamily, storyFamily, backendData,
    sectionOrder, sectionVisibility, sectionLayouts,
    photos, showHeroPreview, refreshAllData, reloadEvent, whenEventLoaded,
    saveThemeToDraft, loadThemeFromDraft, eventLang, markDirty,
  } = ctx;

  /* ================================================================ */
  /*  The invitation's language (TD-06 §7, О2)                        */
  /* ================================================================ */
  // What guests first see. Changed only by the host in Info — never by the
  // screen's language. Sent only when chosen there; a new invitation takes
  // the screen's language unless one is chosen.
  const INVITATION_LANGS = ['mk', 'sq', 'en'];
  const chosenLang = ref(null);
  const invitationLang = computed(() => chosenLang.value || eventLang?.value || locale.value);

  function setInvitationLang(lang) {
    if (!INVITATION_LANGS.includes(lang) || lang === invitationLang.value) return;
    chosenLang.value = lang;
    markDirty();
  }

  function langToSend() {
    if (savingExistingEvent()) return chosenLang.value || null;
    return chosenLang.value || locale.value;
  }

  /* ================================================================ */
  /*  Global save                                                     */
  /* ================================================================ */

  /** Saving an event that already exists on the server (not a draft or a first create). */
  function savingExistingEvent() {
    return isAuthenticated() && !!editEventId.value;
  }

  /**
   * The entries of a section to save, or null when they are left out.
   * TD-06 О4: an existing event's lists are saved item by item, as they are
   * changed; the whole-invitation save carries them only when creating.
   */
  function sectionToSend(key, items) {
    if (savingExistingEvent()) return null;
    return withoutUnsavedExamples(items, key);
  }

  function currentPayloadArgs() {
    return {
      // INV-403: an existing event that was not read — its names, date,
      // place and settings on screen are the design's demo, never sent.
      eventLoaded:       eventLoad.value !== 'failed' && eventLoad.value !== 'loading',
      config,
      rootBg: rootBg.value,
      palette,
      fonts,
      buttonStyle,
      cardStyle,
      spacingPreset:     spacingPreset.value,
      rsvpConfig,
      entryType:         entryType.value,
      entryDesign:       entryDesign.value,
      musicTrack:        musicTrack.value,
      signLook:          signLook.value,
      scratchDate:       scratchDate.value,
      sectionOrder:      sectionOrder.value,
      sectionVisibility: sectionVisibility.value,
      sectionLayouts:    { ...sectionLayouts },
      // INV-401: a design's examples shown in an empty section of an existing
      // event are not the person's content — never sent as such.
      // INV-402: a section of an existing event that was not read from the
      // server is left out (null), never sent as an empty list.
      eventDetailItems:  sectionToSend('eventDetails', eventDetails.items.value),
      agendaItems:       sectionToSend('agenda', agenda.items.value),
      ourStoryItems:     sectionToSend('ourStory', ourStory.items.value),
      invitationName:    route.params.design || preset.id,
      // TD-06 О2: a new event takes the screen's language; an existing one
      // changes only when the host chose another in Info (null: unchanged).
      lang:              langToSend(),
      // An existing event keeps its own category; a new one takes what was
      // chosen in onboarding (INV-104) — not always a wedding.
      categoryType:      backendData.value?.event?.eventCategory || onboardingStore.selectedCategory || 'WEDDING',
      typeCode:          editEventId.value ? undefined : onboardingStore.selectedTypeCode || undefined,
      timezone:          config.eventTimezone,
      heroFamily:        heroFamily.value,
      detailsFamily:     detailsFamily.value,
      scheduleFamily:    scheduleFamily.value,
      storyFamily:       storyFamily.value,
    };
  }

  /* ================================================================ */
  /*  Autosave (IVY-INV-301)                                          */
  /* ================================================================ */
  //
  // Where each state lives:
  //  - guest, or signed in without an event yet → the local draft
  //    (invitationDraft.store): "saved on this device". The event is created
  //    on sign-up / on the explicit Save, with the draft's idempotency key.
  //  - existing event → PUT /events/full/{id} (a full replacement, safe to
  //    repeat). A copy of what is being sent is kept per event until the
  //    server confirms it, so a failure or a closed tab loses nothing.

  // Signed in, no event yet: the server create happens on the explicit Save
  // only — autosave never makes an event nobody asked for.
  const createRequested = ref(false);
  // A copy left unsynced by an earlier visit to this event.
  const unsyncedFromBefore = ref(null);

  function autosaveSnapshot() {
    const payload = buildEventFullPayload(currentPayloadArgs());
    // INV-403: an existing event's story / collage photos are named slot by
    // slot, so replacing or removing one keeps the others.
    const photoSnap = photos.snapshot({ layout: isAuthenticated() && !!editEventId.value });
    return {
      payload,
      photos: photoSnap,
      files: photoSnap.files,
    };
  }

  // INV-502: the last write to this device failed (storage full / blocked) —
  // a draft's latest changes then exist only in memory.
  let deviceCopyFailed = false;

  function persistLocally(snap) {
    try {
      writeLocalCopy(snap);
      deviceCopyFailed = false;
    } catch (err) {
      deviceCopyFailed = true;
      throw err;
    }
  }

  function writeLocalCopy(snap) {
    if (isAuthenticated() && editEventId.value) {
      saveUnsyncedSnapshot(editEventId.value, snap.payload);
      unsyncedFromBefore.value = null;
      return;
    }
    saveThemeToDraft();
    setDraftFullPayload({ ...snap.payload, clientRequestId: getDraftClientRequestId() });
    // Picked photos cannot be written to this device; remember how many, so
    // they are asked for again after sign-in rather than lost unannounced.
    setDraftPendingFiles(pickedPhotoCounts());
  }

  function pickedPhotoCounts() {
    return photos.counts();
  }

  /** Photos picked in this visit that exist only in memory (guest / not created yet). */
  const unsavedPhotoCount = computed(() => {
    const c = pickedPhotoCounts();
    return c.hero + c.story + c.collage;
  });

  async function syncToServer(snap) {
    const creating = !editEventId.value;
    // INV-402: a section that could not be read is never saved over. Nothing
    // goes to the server until it is read again ("Try again").
    // INV-403: the same for the event itself — when it could not be read,
    // what is on screen is the design's demo, not the event.
    if (!creating) {
      // Undo / redo of a list: its item requests first (TD-06 О4).
      await settleEntrySyncs();
      await Promise.all([whenSectionsSettled(), whenEventLoaded()]);
      const failed = [...(eventLoad.value === 'failed' ? ['event'] : []), ...failedSections.value];
      if (failed.length) {
        photos.markFailed(snap.photos, null, { held: true });
        throw new SectionsNotLoadedError(failed);
      }
    }
    // INV-303: the create is recorded before it is sent, so a lost answer is
    // resent with the same key on this account's next sign-in.
    if (creating) markDraftCreateSent(currentAccount());
    let result;
    // The photo layout travels only with the request — never in the local
    // copy, which cannot hold the files it refers to.
    const body = snap.photos?.slots ? { ...snap.payload, ...snap.photos.slots } : snap.payload;
    const withPhotos = !!snap.photos?.sent?.length;
    photos.markUploading(snap.photos);
    try {
      result = await saveFullEvent(
        body,
        snap.files || {},
        {
          ...(creating ? { clientRequestId: getDraftClientRequestId() } : {}),
          ...(withPhotos ? {
            onUploadProgress: (e) => {
              if (e?.total) photos.setProgress(snap.photos, Math.min(100, Math.round((e.loaded / e.total) * 100)));
            },
          } : {}),
        },
      );
    } catch (e) {
      photos.markFailed(snap.photos, e);
      // The key belongs to another account's event (a shared device): a new
      // key, so the next explicit try creates this account's own event.
      if (creating && isClaimedKeyError(e)) renewDraftClientRequestId();
      throw e;
    }
    // The draft became an event; its key must not be reused for another one.
    if (creating) clearDraft();
    return result;
  }

  const autosave = createAutosave({
    snapshot: autosaveSnapshot,
    persistLocal: persistLocally,
    clearLocal: () => { if (editEventId.value) clearUnsyncedSnapshot(editEventId.value); },
    sync: syncToServer,
    canSync: () => isAuthenticated() && (!!editEventId.value || createRequested.value),
    onSynced: (result, snap) => {
      if (snap.photos) {
        photos.markSaved(snap.photos, result);
        showHeroPreview();
      }
      if (!snap.restored) adoptSavedIds(result, snap.payload);
      // The chosen language is the event's now: later saves leave it alone.
      if (snap.payload?.lang && editEventId.value) {
        if (eventLang) eventLang.value = snap.payload.lang;
        if (chosenLang.value === snap.payload.lang) chosenLang.value = null;
      }
    },
  });

  const saveStatus = autosave.status;
  const lastSyncedAt = autosave.lastSyncedAt;

  /* ---- Edit rights (TD-06 §10) ------------------------------------ */
  // GET /events/{id}/my-access says up front whether this person may edit,
  // so the editor opens as a preview with a note instead of the list. A save
  // or an item request answered 403 still counts too (rights can change
  // while the editor is open). The server checks every change regardless.
  const editRefused = ref(false);
  function noteEditRefused(err) {
    if ((err?.status ?? err?.response?.status) === 403) editRefused.value = true;
  }
  watch(autosave.lastError, noteEditRefused);
  watch(
    () => (isEditMode.value && isAuthenticated() ? editEventId.value : null),
    async (eventId) => {
      if (!eventId) return;
      try {
        const res = await eventsService.myAccess(eventId);
        const access = res?.data?.data ?? res?.data ?? res;
        if (eventId === editEventId.value && access?.canEditInvitation === false) editRefused.value = true;
      } catch {
        // No answer (offline, older server): fall back to the first refused save.
      }
    },
    { immediate: true },
  );
  const canEditInvitation = computed(() => !editRefused.value);

  /** Which "saved on this device" it is — the message differs. */
  const saveStatusDetail = computed(() => {
    // INV-402: saving is held back until the sections are read again.
    if (saveStatus.value === SAVE_STATUS.ERROR && isSectionsNotLoaded(autosave.lastError.value)) return 'sectionsNotLoaded';
    if (saveStatus.value !== SAVE_STATUS.LOCAL) return null;
    if (unsyncedFromBefore.value) return 'previous';
    return isAuthenticated() ? 'notCreated' : 'guest';
  });

  onChange(() => {
    if (isEditMode.value) autosave.schedule();
  });

  // Only a confirmed save clears "unsaved changes".
  watch(saveStatus, (s) => {
    if (s === SAVE_STATUS.SYNCED) clearDirty();
  });

  /* ================================================================ */
  /*  The lists' item requests in undo / redo (TD-06 О4)              */
  /* ================================================================ */
  //
  // The lists of an existing event (programme, details, story) are saved item
  // by item (TD-06 О4), so undo / redo of a list (useInvitationHistory) sends
  // the difference as item requests; the save waits for them, and the status
  // says "Saving…" until the server confirms all of it.

  const serverBacked = () => isAuthenticated() && !!editEventId.value;

  // The item requests of an existing event's lists, per section.
  const ENTRY_API = {
    agenda: {
      create: (eventId, fields) => agendaApi.createItem(eventId, fields),
      update: (eventId, id, fields) => agendaApi.updateItem(eventId, id, fields),
      remove: (eventId, id) => agendaApi.deleteItem(eventId, id),
    },
    eventDetails: {
      create: (eventId, fields) => eventDetailsService.create({ ...fields, eventId }),
      update: (eventId, id, fields) => eventDetailsService.update(id, { ...fields, eventId }),
      remove: (_eventId, id) => eventDetailsService.remove(id),
    },
    ourStory: {
      create: (eventId, fields) => ourStoryApi.create({ ...fields, eventId }),
      update: (eventId, id, fields) => ourStoryApi.update(id, { ...fields, eventId }),
      remove: (_eventId, id) => ourStoryApi.remove(id),
    },
  };
  const entryContent = ({ id, _localId, _example, ...rest }) => rest;
  const serverIdOf = (item) =>
    item?.id && !item._example && !String(item.id).startsWith('_local_') ? item.id : null;
  const entryFields = (section, item) => {
    const fields = entryContent(item);
    return section === 'agenda' ? { ...fields, type: fields.agendaType || fields.type } : fields;
  };

  // Item requests an undo / redo set off; the next save waits for them.
  const entrySyncs = new Set();
  let entrySyncError = null;
  function trackEntrySync(promise) {
    const tracked = promise
      .catch((e) => { noteEditRefused(e); entrySyncError = entrySyncError || e; })
      .finally(() => entrySyncs.delete(tracked));
    entrySyncs.add(tracked);
  }
  async function settleEntrySyncs() {
    while (entrySyncs.size) await Promise.all([...entrySyncs]);
    if (entrySyncError) {
      const e = entrySyncError;
      entrySyncError = null;
      throw e;
    }
  }

  /** What changed between two states of a list, sent as item requests. */
  async function syncEntries(section, listRef, before, target) {
    const api = ENTRY_API[section];
    const eventId = editEventId.value;
    const beforeById = new Map(before.filter(serverIdOf).map((x) => [x.id, x]));
    const kept = new Set(target.map(serverIdOf).filter(Boolean));
    for (const id of beforeById.keys()) {
      if (!kept.has(id)) await api.remove(eventId, id);
    }
    for (const item of target) {
      const id = serverIdOf(item);
      if (!id) continue; // the design's examples are never sent
      if (beforeById.has(id)) {
        const was = JSON.stringify(entryContent(beforeById.get(id)));
        if (was !== JSON.stringify(entryContent(item))) await api.update(eventId, id, entryFields(section, item));
        continue;
      }
      // Deleted on the server since: created again, under a new id.
      const created = await api.create(eventId, entryFields(section, item));
      const newId = created?.id;
      if (!newId) continue;
      rememberId(id, newId);
      listRef.value = listRef.value.map((x) => (x.id === id ? { ...x, id: newId } : x));
    }
  }

  /** A section's entries: what counts is the content, not the ids a save gives. */
  function entriesField(section, listRef) {
    return {
      read: () => listRef.value,
      content: (list) => (list || []).map(entryContent),
      write: (list) => {
        if (serverBacked()) {
          // The id the entry has now (it may have been created again since).
          const before = listRef.value;
          const target = list.map((item) => (item.id ? { ...item, id: currentIdOf(item.id) } : item));
          listRef.value = target;
          trackEntrySync(syncEntries(section, listRef, before, target));
          return;
        }
        // A draft: its entries live on this device too.
        const local = list.map((item) => {
          const localId = item._localId || (String(item.id || '').startsWith('_local_') ? item.id : generateLocalId());
          return { ...item, _localId: localId, id: localId };
        });
        listRef.value = local;
        replaceDraftItems(section, local);
      },
    };
  }

  async function reloadAfterRestore() {
    await refreshAllData();
    const invConfig = await fetchInvitationConfig();
    if (invConfig) loadThemeFromDraft(invConfig);
    await loadEditData();
  }

  /** Resend after a failure — or send the copy an earlier visit left unsynced. */
  async function retrySave() {
    // INV-403: the event itself first, when it could not be read.
    if (eventLoad.value === 'failed') {
      const loaded = await reloadEvent();
      if (!loaded) return autosave.retry();
    }
    // INV-402: first read again what could not be read; only then save.
    if (failedSections.value.length) {
      const loaded = await retryFailedSections();
      if (!loaded) return autosave.retry();
    }
    const left = unsyncedFromBefore.value;
    if (left) {
      const outcome = await autosave.retry({
        snapshot: () => ({ payload: left.payload, files: {}, restored: true }),
      });
      if (outcome.synced) {
        unsyncedFromBefore.value = null;
        await reloadAfterRestore();
      }
      return outcome;
    }
    return autosave.retry();
  }

  /** @param {{ to?: string }} [next] where a saved invitation leads, by route name */
  async function onGlobalSave({ to } = {}) {
    // TD-06 §4: an open entry's last change first (it saves by itself 1.5 s later).
    await ctx.flushItemEdits?.();
    if (isAuthenticated()) {
      createRequested.value = true;
      // A new event is a draft; an existing one says so itself.
      const isDraft = !editEventId.value || backendData.value?.event?.status === 'DRAFT';
      let outcome = await autosave.flush();
      // A change made while that save ran is still waiting — send it too.
      if (outcome.synced && autosave.isPending()) outcome = await autosave.flush();
      if (outcome.synced) {
        clearDirty();
        await router.push({ name: to || (isDraft ? 'dashboard.invitation-saved' : 'dashboard.overview'), params: { lang: locale.value } });
      } else if (isSectionsNotLoaded(outcome.error)) {
        toast.error(t('editSection.sectionStates.loadFailed.saveBlocked'));
      } else if (outcome.error) {
        toast.apiError(outcome.error);
      }
      return;
    }
    // Guest: keep everything on this device (with the idempotency key) and
    // ask for an account only now, at the final action (INV-104). The dialog
    // says the draft is in this browser only; cancelling keeps editing.
    await autosave.flush();
    authGateOpen.value = true;
  }

  /* ================================================================ */
  /*  Sign-up / sign-in at the final action (INV-104)                 */
  /* ================================================================ */

  const authGateOpen = ref(false);

  function closeAuthGate() {
    authGateOpen.value = false;
  }

  /** To sign-up or sign-in with the draft; it is created there (useDraftSync). */
  async function continueToAuth(kind) {
    await autosave.flush();
    authGateOpen.value = false;
    // The draft is on this device; leaving is not losing it.
    clearDirty();
    putInvitationFirst();
    router.push({ name: kind === 'login' ? 'login' : 'signup', params: { lang: locale.value } });
  }

  // Arriving back from sign-in with a draft: ?resume=choose (the account
  // already has an event — never created or merged on its own) or
  // ?resume=failed (the create did not go through). ?photos=N: photos picked
  // before signing in that have to be added again.
  const resumeMode = ref(['choose', 'failed'].includes(route.query.resume) ? route.query.resume : null);
  // Why it asks (INV-303): the account has events (default), could not be
  // checked, or the draft was already saved by another account on this device.
  const resumeConflict = ref(Object.values(RESUME_CONFLICT).includes(route.query.conflict) ? route.query.conflict : RESUME_CONFLICT.EVENTS);
  const photosToReAdd = ref(Math.max(0, parseInt(route.query.photos, 10) || 0));

  function dropResumeQuery(keys) {
    const query = { ...route.query };
    keys.forEach((k) => delete query[k]);
    router.replace({ query }).catch(() => {});
  }

  /** "Save as a new event" / "Try again": the explicit save, nothing else. */
  async function saveDraftAsNewEvent() {
    resumeMode.value = null;
    await onGlobalSave();
    if (saveStatus.value !== SAVE_STATUS.SYNCED) resumeMode.value = 'failed';
  }

  /** "Keep it on this device for now". */
  function keepDraftForLater() {
    resumeMode.value = null;
    dropResumeQuery(['resume', 'conflict']);
  }

  /**
   * "Discard this draft" — only after the dialog's confirmation, which names
   * what goes (INV-302). The same deletion as the start page's: the draft and
   * the type/basics/design chosen for it; events in the account stay.
   */
  async function discardDraft() {
    discardLocalDraft();
    resumeMode.value = null;
    clearDirty();
    router.push(await landingAfterAuth(locale.value));
  }

  // ?saved=1: the draft just became an event of the new account.
  const savedNotice = computed(() => route.query.saved === '1');
  function dismissSavedNotice() {
    dropResumeQuery(['saved']);
  }

  function dismissPhotosNotice() {
    photosToReAdd.value = 0;
    dropResumeQuery(['photos']);
  }

  /**
   * Writes what is pending before the editor is left for another step of the
   * flow (INV-102) or the preview. A draft is on this device, an event in the
   * account; either way nothing is lost by leaving, so no "unsaved" prompt.
   */
  async function flushBeforeLeaving() {
    await autosave.flush();
    if (!editEventId.value || saveStatus.value === SAVE_STATUS.SYNCED) clearDirty();
  }

  /* ================================================================ */
  /*  Leaving with unsaved changes (INV-502)                          */
  /* ================================================================ */

  /**
   * What leaving now would lose, if anything:
   *  - 'event' — an existing event with a change from this visit that the
   *    server has not confirmed (waiting, failed, offline, held by INV-402);
   *  - 'draft' — a draft whose latest change could not be written to this
   *    device. A draft that was written is not lost by leaving (INV-102).
   *  - 'guest' — FD-06a §4: a visitor without an account who changed
   *    something and is leaving the creation flow (`to`; a closing tab has
   *    none). The draft is on this device and stays there; the question is
   *    whether to make an account for it. Not asked on the way to another
   *    step of the flow, or to sign-in / sign-up.
   * Nothing after a confirmed save.
   */
  const FLOW_ROUTES = new Set(['EventCategoryPage', 'EventBasicsPage', 'EventInvitationsPage', 'login', 'signup']);

  function unsavedOnLeave(to) {
    if (!changed.value) return null;
    if (isAuthenticated() && editEventId.value) {
      return saveStatus.value === SAVE_STATUS.SYNCED ? null : 'event';
    }
    if (deviceCopyFailed) return 'draft';
    if (isAuthenticated()) return null;
    return to && FLOW_ROUTES.has(to.name) ? null : 'guest';
  }

  const leavePrompt = reactive({ open: false, kind: 'event', busy: false, failed: false });
  let leaveResolve = null;

  function askToLeave(to) {
    leavePrompt.kind = unsavedOnLeave(to) || 'event';
    leavePrompt.busy = false;
    leavePrompt.failed = false;
    leavePrompt.open = true;
    // The navigation waits on a question, not on loading: the route loader
    // (started by the app's guard) would cover the dialog.
    stopLoading();
    return new Promise((resolve) => { leaveResolve = resolve; });
  }

  function answerLeave(leave) {
    leavePrompt.open = false;
    leavePrompt.busy = false;
    if (leave) startLoading();
    const resolve = leaveResolve;
    leaveResolve = null;
    resolve?.(leave);
  }

  /** "Keep editing". */
  function stayInEditor() {
    if (!leavePrompt.busy) answerLeave(false);
  }

  /** "Save and exit": leaves only once the save is confirmed. */
  async function saveAndLeave() {
    if (leavePrompt.busy) return;
    leavePrompt.busy = true;
    leavePrompt.failed = false;
    try {
      if (leavePrompt.kind === 'event') {
        const outcome = await retrySave();
        // A change made while that save ran is still waiting — send it too.
        if (outcome?.synced && autosave.isPending()) await autosave.flush();
      } else {
        await autosave.flush();
      }
    } catch (err) {
      console.warn('[invitation] save before leaving failed', err);
    }
    if (!leavePrompt.open) return;
    // 'guest' is not something unsaved: the draft was written to this device.
    const left = unsavedOnLeave();
    if (!left || left === 'guest') {
      answerLeave(true);
    } else {
      leavePrompt.busy = false;
      leavePrompt.failed = true;
    }
  }

  /** "Discard changes": nothing waiting is written; the device copy goes. */
  function discardAndLeave() {
    if (leavePrompt.busy) return;
    autosave.dispose();
    if (leavePrompt.kind === 'event' && editEventId.value) clearUnsyncedSnapshot(editEventId.value);
    answerLeave(true);
  }

  /** FD-06a §4 "Leave": out of the editor; the draft stays on this device. */
  async function leaveKeepingDraft() {
    if (leavePrompt.busy) return;
    try { await autosave.flush(); } catch (err) { console.warn('[invitation] draft write before leaving failed', err); }
    answerLeave(true);
  }

  /**
   * FD-06a §4 "Create an account" / "I already have an account": the
   * navigation that asked is dropped, and the draft goes to sign-up or
   * sign-in, where it becomes an event (useDraftSync).
   */
  async function authInsteadOfLeaving(kind) {
    if (leavePrompt.busy) return;
    answerLeave(false);
    await continueToAuth(kind);
  }

  let removeLeaveGuard = null;
  function guardLeaving() {
    removeLeaveGuard = setupUnsavedGuard(router, {
      isUnsaved: (to) => !!unsavedOnLeave(to),
      // FD-06a: for a visitor without an account, going from the editor back
      // to the design's plain page (Back after "Edit this invitation") leaves
      // the editor, though the address is the same page's.
      staysOnPage: (to, from) => ctx.staysOnPage(to, from)
        && (isAuthenticated() || invitationPageKey(to) === invitationPageKey(from)),
      // Write what is waiting first; a change that saves needs no question.
      settle: async () => {
        await ctx.flushItemEdits?.();
        if (autosave.hasScheduled()) await autosave.flush();
        else await autosave.whenIdle();
      },
      // A closing tab: the device copy is written synchronously; the server
      // save may not finish, so an event still asks (the browser's own text).
      beforeUnload: () => {
        if (ctx.hasPendingItemEdit?.()) ctx.flushItemEdits();
        if (autosave.hasScheduled()) autosave.flush();
      },
      confirmLeave: askToLeave,
    });
  }

  /** The invitation as a guest will see it — the draft, without the editor. */
  async function openGuestPreview() {
    await flushBeforeLeaving();
    const query = { ...route.query, preview: '1' };
    delete query.edit;
    delete query.step;
    if (editEventId.value) { query.eventId = editEventId.value; delete query.new; }
    router.push({ path: route.path, query });
  }

  /** Back from the preview: the same page, so the draft in it stays (INV-602). */
  function backToEditor() {
    const query = { ...route.query, edit: 'true' };
    delete query.preview;
    delete query.step;
    delete query.isPrivate;
    return router.push({ path: route.path, query });
  }

  /** Previewing an unsaved draft: the page shows the way back to the editor. */
  const isDraftPreview = computed(() => !isEditMode.value && route.query.preview === '1');

  /** On unmount: registered by useWeddingInvitation after the history exists. */
  function teardown() {
    // INV-502: the guard and the unload listener go with the editor.
    removeLeaveGuard?.();
    removeLeaveGuard = null;
    ctx.editHistory.dispose();
    if (leaveResolve) answerLeave(false);
    // A debounced change not yet written: write it now rather than drop it.
    if (ctx.hasPendingItemEdit?.()) ctx.flushItemEdits();
    if (autosave.hasScheduled()) autosave.flush();
    autosave.dispose();
  }

  return {
    invitationLang, setInvitationLang,
    savingExistingEvent, sectionToSend, currentPayloadArgs,
    createRequested, unsyncedFromBefore, autosave, saveStatus, saveError: autosave.lastError, lastSyncedAt, saveStatusDetail,
    canEditInvitation, noteEditRefused,
    unsavedPhotoCount, syncToServer,
    serverBacked, entriesField, settleEntrySyncs,
    reloadAfterRestore, retrySave, onGlobalSave,
    authGateOpen, closeAuthGate, continueToAuth,
    resumeMode, resumeConflict, photosToReAdd,
    saveDraftAsNewEvent, keepDraftForLater, discardDraft,
    savedNotice, dismissSavedNotice, dismissPhotosNotice, flushBeforeLeaving,
    leavePrompt, saveAndLeave, discardAndLeave, stayInEditor, guardLeaving,
    leaveKeepingDraft, authInsteadOfLeaving,
    openGuestPreview, backToEditor, isDraftPreview,
    teardown,
  };
}
