import { DESIGN_PRESETS } from '@/config/designPresets/index.js';
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { guestPreviewNotes, basicsProblems, exampleChecks } from '@/utils/guestPreviewNotes';
import { onboardingStore, setInvitationName, setInvitationPath } from '@/store/onboarding.store';
import { useCreationSteps } from '@/composables/useCreationSteps';
import { editorCurrentStep, hasOwnDetails, isExampleItem, isUnsavedExample } from '@/utils/creationSteps';
import { demoBasicsLeft } from '@/utils/demoBasics';
import { isAuthenticated } from '@/services/auth.service';
import { useToast } from '@/composables/useToast';
import { basicsTyped } from '@/utils/creationDraft';
import { celebratedAgeError, usesCoupleNames, validateBasics, rsvpDeadlineProblem } from '@/utils/eventBasics';
import { parseHex } from '@/composables/useBrandContrast';
import { readabilityChecks } from '@/utils/colorReadability';
import { historyShortcut, isTextEditingTarget } from '@/composables/useEditHistory';
import { invitationTemplateService } from '@/services/invitationTemplate.service';
import { presetIdOf } from '@/utils/templateCatalog';
import {
  BUILDER_DESIGN_ID, switchableDesigns, designName, hiddenContentFor, ownStoryCounts,
} from '@/utils/designSwitch';
import { needsHigherPackage, premiumUpgradeOffers } from '@/utils/premiumDesign';
import { DESIGN_NEEDS_PACKAGE_ERROR_CODE, prePublishCheck } from '@/utils/prePublishCheck';
import { addOnsService } from '@/services/addOns.service';
import { packageService } from '@/services/package.service';
import { ENTRY_TYPES } from '@/config/entryCatalog.js';
import { ANIMATED_DESIGNS, isAnimatedDesign, lookOfVariant, variantOfLook, variantsOf, introsOf, introFor, INTRO_ENTRY_TYPE } from '@/animated';
import { ageOf } from '@/utils/celebratedAge';
import {
  CUSTOM_THEME_PALETTES, HERO_FAMILY_OPTIONS, DETAILS_FAMILY_OPTIONS, SCHEDULE_FAMILY_OPTIONS,
  STORY_FAMILY_OPTIONS, STORY_FIELD_CONFIGS,
} from '@/components/invitations/editor/editorOptions';

/**
 * The keys a link into the editor may carry (`?section=<key>`, TD-06 §6), and
 * the editor's section each one opens.
 */
export const EDITOR_SECTION_LINKS = Object.freeze({
  info: 'info',
  company: 'company',
  school: 'school',
  hero: 'hero',
  entry: 'entry',
  details: 'details',
  agendaList: 'agendaList',
  story: 'ourStoryList',
  storyPhotos: 'ourStoryImages',
  collage: 'collage',
  rsvp: 'rsvp',
  look: 'look',
});

/**
 * The editor's own state and handlers (TD-06 §9, moved from
 * UnifiedWeddingInvitation): the guest preview's notes, the steps of a new
 * invitation, the design switch, the photo slots, the theme and colour
 * controls and the undo / redo keys. The page calls it during its setup (so
 * its watchers and hooks keep their place); InvitationEditor.vue draws it.
 *
 * @param {object} p
 * @param {object} p.inv             useWeddingInvitation's object
 * @param {import('vue').Ref} p.preset          the design's preset (computed)
 * @param {import('vue').Ref} p.designId        the route's design
 * @param {import('vue').Ref} p.isBuilder       the builder ("my-wedding")
 * @param {import('vue').Ref} p.isEmbedPreview  inside the catalogue's preview
 * @param {import('vue').Ref} p.isGuestPreview  the editor's "preview as guest"
 * @param {import('vue').Ref} p.eventNotActive  the event takes no replies
 */
export function useInvitationEditor({ inv, preset, designId, isBuilder, isEmbedPreview, isGuestPreview, eventNotActive }) {
  const route = useRoute();
  const router = useRouter();
  const toast = useToast();
  const {
    config, palette, fonts, buttonStyle, cardStyle, rsvpConfig, rootBg,
    showEntry, showAgenda, entryType, heroFamily, detailsFamily, scheduleFamily, storyFamily,
    isEditMode, activeRootSection, selectSection, dirty, markDirty, clearDirty,
    authGateOpen, resumeMode, leavePrompt,
    openGuestPreview, backToEditor, isDraftPreview, isNewUnsaved, flushBeforeLeaving, basicsKnown,
    undoEdit, redoEdit, onHistoryRestored,
    isSectionVisible, sectionHasContent,
    eventId, isPrivate, detailCards, backendData, agenda, eventDetails, ourStory, photos, loading,
    contrastCardBg, t, OUR_STORY_FIELD_CONFIG, entryDesign, onEntryChange, setSectionShown,
  } = inv;

  // "Edit entry" on the overlay opens the entry section through the editor
  // layout (bound by the page to InvitationEditor, which passes it on).
  const editLayoutRef = ref(null);

  // A title, not a couple, for everything but weddings and anniversaries (INV-104).
  const titleMode = computed(() => {
    const category = backendData.value?.event?.eventCategory || (eventId ? '' : onboardingStore.selectedCategory
      // Opened by its address, no occasion chosen: the one the design is for.
      || DESIGN_PRESETS[designId.value]?.category);
    return !!category && !usesCoupleNames(category);
  });

  // The birthday designs say which birthday it is, so they ask for it.
  const asksAge = computed(() => ANIMATED_DESIGNS[designId.value]?.category === 'BIRTHDAY');
  const requiredAge = computed(() => (asksAge.value ? ageOf(config.celebratedAge) : undefined));

  // "HH:mm" of the start, when one is set (INV-104).
  const weddingTimeValue = computed(() => /T(\d{2}:\d{2})/.exec(config.weddingDateTime || '')?.[1] || '');

  // A whole-page design (src/animated): four colourings and its own openings
  // in place of the free colours, fonts and the list of entries.
  const isAnimated = computed(() => isAnimatedDesign(designId.value));

  const PHONE_MAX = 767;
  const previewDevice = ref(
    typeof window !== 'undefined' && window.matchMedia?.(`(max-width: ${PHONE_MAX}px)`)?.matches ? 'mobile' : 'desktop'
  );

  /** The public or the private link (the programme is only on the private one). */
  function setPreviewPrivate(on) {
    if (!!on === isPrivate.value) return;
    const query = { ...route.query };
    if (on) query.isPrivate = 'true';
    else delete query.isPrivate;
    router.replace({ path: route.path, query });
  }

  const previewCategory = computed(() =>
    backendData.value?.event?.eventCategory || onboardingStore.selectedCategory || 'WEDDING'
  );

  // Elegant Chateau draws only the entered times in every preview, never the example's.
  const drawsOnlyOwnDetails = computed(() => !isAnimated.value && detailsFamily.value === 'chateau');

  const previewNotes = computed(() => {
    if (!isGuestPreview.value) return [];
    // The names, date and place: checked once they are the person's own (or
    // the event's) — the design's demo couple is said to be an example instead.
    const own = basicsKnown.value || !!eventId;
    const visible = (key) => isSectionVisible(key);
    const examples = (list, section) => list.filter((i) => !isUnsavedExample(i, section) && isExampleItem(i, section)).length;
    const date = (config.weddingDateTime || '').slice(0, 10);
    return guestPreviewNotes({
      basicsProblems: own
        ? basicsProblems({ ...validateBasics(editorBasics.value, previewCategory.value), ...celebratedAgeError(requiredAge.value) })
        : [],
      demoBasics: !own,
      nameField: titleMode.value ? 'title' : 'brideName',
      visible: {
        entry: visible('entry'), details: visible('details'), agendaList: visible('agendaList'),
        ourStoryList: visible('ourStoryList'), rsvp: visible('rsvp'),
      },
      hasContent: { agendaList: sectionHasContent.value.agendaList, ourStoryList: sectionHasContent.value.ourStoryList },
      examples: {
        agenda: examples(agenda.items.value, 'agenda'),
        ourStory: examples(ourStory.items.value, 'ourStory'),
      },
      // Not published: said above the preview, with what to do (previewChecks).
      // Elsewhere guests get no example times, so what is missing is said.
      noTimes: !isAnimated.value && (drawsOnlyOwnDetails.value || !notPublishedYet.value) && !detailCards.value.length,
      photos: {
        heroOwn: photos.slot('hero', 0).own,
        storyDrawn: isAnimated.value ? 0 : storyImageMax.value,
        storyOwn: ownPhotoCount('story', storyImageMax.value),
        collageDrawn: !isAnimated.value && entryType.value === 'gallery',
        collageOwn: collageOwnCount.value,
      },
      designHidden: hiddenContent.value,
      showAgenda: showAgenda.value,
      privateLink: isPrivate.value,
      rsvp: {
        deadlineProblem: rsvpDeadlineProblem(rsvpConfig.deadline, date, weddingTimeValue.value, config.eventTimezone),
        // An event not yet published takes no replies (the form is off for guests).
        notOpen: !!eventNotActive.value,
      },
    });
  });

  /* ---- Example times and basics, checked above the preview (task 04) -- */
  // Confirmed as they are: remembered for this visit (they are the person's
  // answer about this preview, not content).
  const confirmedBasics = reactive(new Set());
  const basicsKeyOf = (field) => `${field}:${{
    brideName: `${config.brideName}&${config.groomName}`, date: config.weddingDateTime, location: config.venue,
  }[field]}`;

  const previewChecks = computed(() => {
    if (!isGuestPreview.value || !notPublishedYet.value || loading.value) return [];
    const drawsExamples = !isAnimated.value && !drawsOnlyOwnDetails.value && isSectionVisible('details');
    const items = eventDetails.items.value;
    return exampleChecks({
      details: drawsExamples ? items.filter((i) => isUnsavedExample(i, 'eventDetails')) : [],
      noDetails: drawsExamples && !items.length,
      // Nothing of the person's own yet: one note says it for all (demoBasics).
      basics: basicsKnown.value || eventId
        ? demoBasicsLeft(config, designId.value).filter((f) => !confirmedBasics.has(basicsKeyOf(f)))
        : [],
      titleMode: titleMode.value,
    });
  });

  // Gone to change one of them: the next preview starts at what is left.
  const checksReturn = ref(false);

  /** The time of an entry in the Details panel, by its place in the list. */
  async function focusDetailTime(item) {
    const items = eventDetails.items.value;
    const at = items.findIndex((i) => (item.id ? i.id === item.id : i.type === item.type));
    editLayoutRef.value?.requestSection('details');
    await nextTick();
    await nextTick();
    const card = document.querySelectorAll('[data-open-section="details"] .item-card')[at];
    const toggle = card?.querySelector('.item-toggle');
    if (toggle?.getAttribute('aria-expanded') === 'false') toggle.click();
    await nextTick();
    card?.querySelector('.time-selects select')?.focus();
  }

  async function onPreviewCheck(check, action) {
    const { item, fields } = check;
    if (action === 'edit') {
      checksReturn.value = true;
      if (fields) return editFromPreview({ section: 'info', field: fields[0] });
      await backToEditor();
      await nextTick();
      await nextTick();
      showEntry.value = false;
      return focusDetailTime(item);
    }
    if (action === 'confirm' && fields) {
      for (const field of fields) confirmedBasics.add(basicsKeyOf(field === 'title' ? 'brideName' : field));
      return;
    }
    try {
      if (action === 'confirm') {
        // The same entry, now the person's own: saved with the event.
        const { _example, ...own } = item;
        await inv.handleEventDetailUpdate(own, item);
      } else {
        const others = eventDetails.items.value.filter((i) => (item?.id ? i.id !== item.id : i !== item));
        if (item?.id) await inv.handleEventDetailDelete(item.id, item);
        else if (item) eventDetails.items.value = others;
        // Nothing left to show: the part goes, or the example's times would.
        if (!others.length) setSectionShown('details', false);
      }
      await flushBeforeLeaving();
    } catch (e) {
      toast.apiError(e);
    }
  }

  /** What is left to do from here: check, save to the account, choose a package. */
  const previewNext = computed(() => {
    if (!notPublishedYet.value) return '';
    if (previewChecks.value.length || !prePublishCheck(previewNotes.value).ready) return 'check';
    return isAuthenticated() ? 'packages' : 'save';
  });
  const previewCanSave = computed(() => isGuestPreview.value && !inv.editEventId?.value && !eventId);

  function onPreviewNext(action) {
    return inv.onGlobalSave(action === 'packages' ? { to: 'dashboard.packages' } : undefined);
  }

  /**
   * A note's "Edit": back to the editor — the same page, so nothing typed is
   * lost — at the exact control: an Info field, a section, or the design.
   */
  async function editFromPreview(note) {
    await backToEditor();
    await nextTick();
    await nextTick();
    showEntry.value = false;
    if (note.section === 'info' || note.section === 'design') {
      infoFocus.value = { field: note.section === 'design' ? 'design' : note.field, n: ++infoFocusSeq };
      return;
    }
    editLayoutRef.value?.requestSection(note.section, { focus: note.field !== 'deadline' });
    document.querySelector(`[data-edit-section="${note.section}"]`)?.scrollIntoView?.({ block: 'start' });
    if (note.field === 'deadline') {
      await nextTick();
      await nextTick();
      document.querySelector('[data-rsvp-field="deadline"] input')?.focus();
    }
  }

  /* ---- Steps of a new invitation (INV-102) -------------------------- */
  // Shown while a new invitation is being made (?new=1) and is not an event yet:
  // the editor is the Details and RSVP steps, the guest preview is Preview.
  const showStepper = computed(() =>
    !isEmbedPreview.value && route.query.new === '1' && (isEditMode.value ? isNewUnsaved.value : isDraftPreview.value)
  );

  // The editor's live basics — what the Event step is judged on in here.
  const editorBasics = computed(() => {
    const wall = config.weddingDateTime || '';
    const title = titleMode.value;
    return {
      brideName: title ? '' : config.brideName || '',
      groomName: title ? '' : config.groomName || '',
      title: title ? config.brideName || '' : '',
      date: /^\d{4}-\d{2}-\d{2}/.test(wall) ? wall.slice(0, 10) : '',
      time: weddingTimeValue.value,
      timezone: config.eventTimezone,
      location: { name: config.venue || '', address: config.location || '' },
    };
  });

  const infoFocus = ref(null);
  let infoFocusSeq = 0;

  /** Opens the editor section of a step; from the preview, back to the editor first. */
  async function openEditorStep(key, focusDeadline = false) {
    if (!isEditMode.value) {
      const query = { ...route.query, edit: 'true', step: key };
      delete query.preview;
      await router.push({ path: route.path, query });
      return;
    }
    // The entry overlay would cover the section being opened.
    showEntry.value = false;
    selectSection(key);
    if (focusDeadline) {
      await nextTick();
      await nextTick();
      document.querySelector('[data-rsvp-field="deadline"] input')?.focus();
    }
  }

  // Straight from a design to the editor: no basics were asked for on the way,
  // so they are entered here, in the Info panel (task 15, 28.12).
  const basicsUntouched = computed(() => !basicsKnown.value && !basicsTyped(onboardingStore.eventDetails));

  const { steps: creationSteps, go: goToStep } = useCreationSteps({
    current: () => editorCurrentStep({ preview: isDraftPreview.value, activeSection: activeRootSection.value }),
    context: () => ({
      // The design's demo couple is not the person's basics: until their own are
      // in the editor, the Event step is judged on what onboarding saved.
      basics: basicsKnown.value ? editorBasics.value : onboardingStore.eventDetails,
      basicsState: basicsKnown.value ? 'edited' : basicsUntouched.value ? 'untouched' : undefined,
      rsvpShown: isSectionVisible('rsvp'),
      celebratedAge: requiredAge.value,
      hasDesign: true,
      hasDetails: hasOwnDetails({
        eventDetails: eventDetails.items.value,
        agenda: agenda.items.value,
        ourStory: ourStory.items.value,
      }),
      rsvpDeadline: rsvpConfig.deadline || '',
    }),
    handlers: {
      fix: (step, problem) => {
        // Asked for by the design, so it is only in the editor's Info panel.
        if (problem.field === 'celebratedAge') {
          openEditorStep('info').then(() => { infoFocus.value = { field: problem.field, n: ++infoFocusSeq }; });
          return true;
        }
        if (step === 'event' && basicsUntouched.value) {
          openEditorStep('info').then(() => {
            infoFocus.value = { field: titleMode.value && problem.field === 'brideName' ? 'title' : problem.field, n: ++infoFocusSeq };
          });
          return true;
        }
        if (step === 'event' && isEditMode.value && basicsKnown.value && problem.field !== 'category' && problem.field !== 'type') {
          // Names, date, time, zone and place are all in the Info panel here.
          infoFocus.value = { field: problem.field, n: ++infoFocusSeq };
          return true;
        }
        if (step === 'rsvp') {
          openEditorStep('rsvp', true);
          return true;
        }
        return false;
      },
      open: (step) => {
        if (step === 'details' || step === 'rsvp') {
          openEditorStep(step);
          return true;
        }
        if (step === 'preview') {
          if (isEditMode.value) openGuestPreview();
          return true;
        }
        return false;
      },
      // Leaving for the Event or Design step: the draft is written first.
      leave: () => (isEditMode.value ? flushBeforeLeaving() : undefined),
    },
  });

  const infoInvalidFields = computed(() => !basicsKnown.value ? [] :
    (creationSteps.value.find((s) => s.key === 'event')?.problems || []).map((p) => p.field)
  );

  // Arriving from another step at the Details or RSVP step (?step=…).
  watch(
    () => [route.query.step, isEditMode.value],
    ([step, editing]) => {
      if (editing && showStepper.value && (step === 'rsvp' || step === 'details')) openEditorStep(step);
    },
    { immediate: true },
  );

  // INV-601: arriving from the check before publishing (?fix=<field>) — the
  // editor opens at that exact control once the event is loaded: an Info field,
  // or the RSVP deadline. Used once, then taken off the address.
  const FIX_INFO_FIELDS = new Set(['brideName', 'groomName', 'title', 'celebratedAge', 'date', 'time', 'timezone', 'location', 'design']);
  watch(
    () => [route.query.fix, isEditMode.value, loading.value],
    async ([fix, editing, busy]) => {
      if (!fix || !editing || busy) return;
      const query = { ...route.query };
      delete query.fix;
      await router.replace({ path: route.path, query });
      await nextTick();
      showEntry.value = false;
      if (fix === 'rsvpDeadline') {
        openEditorStep('rsvp', true);
      } else if (FIX_INFO_FIELDS.has(fix)) {
        // A title-only event names its title where the first name goes.
        const field = titleMode.value && (fix === 'brideName' || fix === 'groomName') ? 'title' : fix;
        infoFocus.value = { field, n: ++infoFocusSeq };
      }
    },
    { immediate: true },
  );

  // TD-06 §6: a deep link from the dashboard (?section=<key>) — the editor
  // opens at that section once the event is loaded: in the side list on a
  // computer, in the bottom sheet on a phone. Used once, then taken off the
  // address. A key that is unknown, or a section the design does not draw,
  // leaves the editor on its list of sections.
  watch(
    () => [route.query.section, isEditMode.value, loading.value, editLayoutRef.value],
    async ([section, editing, busy, layout]) => {
      if (!section || !editing || busy || !layout) return;
      const key = EDITOR_SECTION_LINKS[section];
      const query = { ...route.query };
      delete query.section;
      await router.replace({ path: route.path, query });
      if (!key) return;
      await nextTick();
      await nextTick();
      // The entry overlay would cover any other section being opened.
      if (key !== 'entry') showEntry.value = false;
      editLayoutRef.value?.requestSection(key);
    },
    { immediate: true },
  );

  // Remember where this design opens, so the other steps can lead back to it.
  onMounted(() => {
    if (route.query.new !== '1') return;
    // A preview only looks (INV-201): a design opened from the catalogue's
    // "Preview" must not become the chosen one. The editor's own "preview as
    // guest" is the design already recorded when it was opened for editing.
    if (route.query.preview === '1') return;
    const path = route.path.replace(/^\/[^/]+\//, '');
    if (path.startsWith('invitations/')) setInvitationPath(path);
  });

  /* ---- Changing the design (INV-203) --------------------------------- */
  // The design is the route's :design. Changing it keeps this page and its
  // state: only the look is reset to the new preset (or to how that design was
  // left earlier in this visit); every piece of content stays. Watched by id,
  // not by preset — the builder and Coastal Breeze share one preset.
  const paletteNameByDesign = new Map();
  watch(designId, (to, from) => {
    if (!to || to === from) return;
    paletteNameByDesign.set(from, activePaletteName.value);
    inv.resetToPreset(preset.value, { from, to });
    activePaletteName.value = paletteNameByDesign.get(to) ?? 'Original';
    // A changed design is a change to save (autosave picks it up).
    if (isEditMode.value) markDirty();
    // INV-801: the new look is not an undoable step; steps about the old
    // design's style no longer apply (content steps stay).
    inv.forgetStyleHistory();
  });

  const switchDesigns = ref([]);
  const designsLoading = ref(false);
  const designsError = ref(false);
  const designSwitching = ref(false);
  const designAnnouncement = ref('');
  let designsLoaded = false;

  // The designs of this event's category — the same list as the catalogue.
  const switchCategory = computed(() =>
    backendData.value?.event?.eventCategory || onboardingStore.selectedCategory || 'WEDDING'
  );

  async function loadDesigns() {
    if (designsLoading.value) return;
    designsLoading.value = true;
    designsError.value = false;
    try {
      const list = await invitationTemplateService.listByCategory(switchCategory.value);
      switchDesigns.value = switchableDesigns(Array.isArray(list) ? list : []);
      designsLoaded = true;
    } catch (e) {
      console.error('Failed to load designs:', e);
      designsError.value = true;
    } finally {
      designsLoading.value = false;
    }
  }

  function onDesignSwitchOpen() {
    if (!designsLoaded) loadDesigns();
  }

  const currentDesignName = computed(() =>
    designId.value === BUILDER_DESIGN_ID
      ? t('editSection.designSwitch.builderName')
      : designName(designId.value, switchDesigns.value, t)
  );

  /* ---- A premium design and the event's package (TD-18) -------------- */
  const notPublishedYet = computed(() =>
    ['DRAFT', 'PENDING'].includes(backendData.value?.event?.status || 'DRAFT'));
  // The design asked for that the event's package does not include.
  const designNeedsPackage = ref(null);
  // The last design the server took, to go back to when it refuses one.
  let acceptedDesign = '';

  async function upgradeOffers() {
    if (!eventId || notPublishedYet.value) return [];
    try {
      const [held, sold] = await Promise.all([addOnsService.forEvent(eventId), packageService.listByCategory(switchCategory.value)]);
      return premiumUpgradeOffers(held?.data ?? held, sold?.data ?? sold);
    } catch {
      return []; // not known: the save says it
    }
  }

  function goToPackages() {
    designNeedsPackage.value = null;
    router.push({ name: 'dashboard.packages', params: { lang: route.params.lang || 'mk' } });
  }

  // Refused on saving: a payment with the basic package is under way, or the
  // design was changed in the address.
  watch(inv.saveError, async (err) => {
    if (err?.errorCode !== DESIGN_NEEDS_PACKAGE_ERROR_CODE) return;
    const refused = { name: designName(designId.value, switchDesigns.value, t), offers: await upgradeOffers() };
    const back = acceptedDesign || presetIdOf(backendData.value?.invitationName);
    if (back && back !== designId.value) await switchDesign({ presetId: back, name: designName(back, switchDesigns.value, t) });
    designNeedsPackage.value = refused;
  });

  async function switchDesign(target) {
    if (!target?.presetId || target.presetId === designId.value || designSwitching.value) return;
    designSwitching.value = true;
    designAnnouncement.value = '';
    designNeedsPackage.value = null;
    if (needsHigherPackage(target.presetId, [])) {
      const offers = await upgradeOffers();
      if (offers.length) {
        designNeedsPackage.value = { name: target.name, offers };
        designSwitching.value = false;
        return;
      }
    }
    acceptedDesign = designId.value;
    // Not leaving the editor — the content stays on this page — so the
    // "unsaved changes" guard (meant for leaving) is not asked; the design
    // watcher marks the invitation unsaved again right after.
    const wasDirty = dirty.value;
    clearDirty();
    try {
      await router.replace({
        name: route.name,
        params: { ...route.params, design: target.presetId },
        query: { ...route.query },
      });
    } catch (e) {
      console.error('Design switch navigation failed:', e);
    } finally {
      designSwitching.value = false;
    }
    if (designId.value !== target.presetId) {
      if (wasDirty) markDirty();
      return;
    }
    // A new invitation: the other steps (stepper, resume) open this design now.
    if (isNewUnsaved.value) {
      setInvitationName(target.templateId);
      setInvitationPath(`invitations/${target.presetId}`);
    }
    designAnnouncement.value = t('editSection.designSwitch.switched', { name: target.name });
  }

  // What the person added that the current look does not draw (kept, and said).
  const hiddenContent = computed(() => hiddenContentFor(
    { storyFamily: storyFamily.value, entryType: entryType.value, entryVisible: isSectionVisible('entry') },
    {
      storyPhotos: ownPhotoCount('story', 4),
      collagePhotos: ownPhotoCount('collage', COLLAGE_MAX),
      ...ownStoryCounts(ourStory.items.value),
    },
  ));

  // Max story images per family
  const STORY_IMAGE_LIMITS = { parisian: 1, coastal: 0, persian: 4, collage: 4, chateau: 0 };
  const storyImageMax = computed(() => STORY_IMAGE_LIMITS[storyFamily.value] || 4);

  /* ---- Photo slots (INV-403) ---------------------------------------- */
  // Each slot shows what its photo is in (useInvitationPhotos): the editor's
  // state, not a guess. The design's demo photo fills a slot nobody chose a
  // photo for, marked as an example.

  // Default placeholder images from config (set on init)
  const defaultStoryPhotos = config.storyPhotos.map(p => p.url);
  const COLLAGE_MAX = 6;
  const defaultCollagePhotos = config.galleryPhotos.map(p => p.url);
  const EXAMPLES = { story: defaultStoryPhotos, collage: defaultCollagePhotos, hero: [] };

  /** A slot as the editor shows it (reactive: read in the template). */
  function photoSlot(name, index) {
    return photos.slot(name, index, EXAMPLES[name]?.[index] || '');
  }

  function ownPhotoCount(name, size) {
    let n = 0;
    for (let i = 0; i < size; i++) if (photos.slot(name, i).own) n++;
    return n;
  }

  const collageOwnCount = computed(() => ownPhotoCount('collage', COLLAGE_MAX));

  // What the preview draws: the picked photo, the saved one, or the example.
  // Only in the editor — guests see the event's own photos (applyBackendData).
  const storyPreviewUrls = computed(() => {
    const urls = [];
    for (let i = 0; i < storyImageMax.value; i++) {
      const url = photos.previewUrl('story', i, defaultStoryPhotos[i] || '');
      if (url) urls.push(url);
    }
    return urls;
  });

  watch(storyPreviewUrls, (urls) => {
    if (!isEditMode.value || !urls.length) return;
    config.storyPhotos = urls.map((url, i) => ({ url, alt: `Photo ${i + 1}` }));
    config.storyImageUrl = urls[0];
  }, { immediate: true });

  const collagePreviewUrls = computed(() => {
    const urls = [];
    for (let i = 0; i < COLLAGE_MAX; i++) {
      const url = photos.previewUrl('collage', i, defaultCollagePhotos[i] || '');
      if (url) urls.push(url);
    }
    return urls;
  });

  watch(collagePreviewUrls, (urls) => {
    if (!isEditMode.value || !urls.length) return;
    config.galleryPhotos = urls.map((url, i) => ({ url, alt: `Photo ${i + 1}` }));
  });

  // --- Theme palettes: original preset + 10 custom ---
  const ORIGINAL_PALETTE = reactive({
    name: 'Original',
    accent: preset.value.palette.accent,
    secondary: preset.value.palette.secondary,
    text: preset.value.palette.text,
    rootBg: preset.value.rootBg || '#fff',
    cardBg: preset.value.cardStyle.cardBg,
    sectionBg: preset.value.cardStyle.sectionBg,
    dark: false,
    original: true,
  });

  // Sync ORIGINAL_PALETTE when preset changes (design switch)
  watch(preset, (p) => {
    Object.assign(ORIGINAL_PALETTE, {
      accent: p.palette.accent,
      secondary: p.palette.secondary,
      text: p.palette.text,
      rootBg: p.rootBg || '#fff',
      cardBg: p.cardStyle.cardBg,
      sectionBg: p.cardStyle.sectionBg,
    });
    // Which palette is marked chosen is set with the design (watch on designId).
  });


  const THEME_PALETTES = [ORIGINAL_PALETTE, ...CUSTOM_THEME_PALETTES];

  const activePaletteName = ref('Original');
  // INV-503: a typed hex code not applied yet, and whether it was wrong.
  const hexDrafts = reactive({});
  const hexErrors = reactive({});

  function applyThemePalette(p) {
    activePaletteName.value = p.name;
    // A typed code that was never applied does not outlive the theme.
    for (const k of Object.keys(hexDrafts)) delete hexDrafts[k];
    for (const k of Object.keys(hexErrors)) hexErrors[k] = false;
    rootBg.value = p.rootBg;
    Object.assign(palette, { accent: p.accent, secondary: p.secondary, text: p.text });
    Object.assign(cardStyle, { sectionBg: p.sectionBg, cardBg: p.cardBg });
    Object.assign(buttonStyle, { bg: p.accent, text: p.dark ? '#111111' : '#ffffff' });
    // Reset button style for original
    if (p.original) {
      Object.assign(buttonStyle, { ...preset.value.buttonStyle });
    }
    markDirty();
  }

  /* ---- Animated designs: colouring and opening ----------------------- */
  const animatedVariants = computed(() => variantsOf(designId.value, route.params.lang || 'mk'));
  const animatedVariant = computed(() => variantOfLook(designId.value, { rootBg: rootBg.value, palette }));
  // The openings offered: the animated design's own three, else the catalogue's six.
  const entryOptions = computed(() => (isAnimated.value
    ? introsOf(designId.value, route.params.lang || 'mk')
    : ENTRY_TYPES.map((id) => ({ id, name: t(`editSection.entries.${id}`) }))));
  // '' = no animation: the opening's section is off, as its switch leaves it.
  const currentEntry = computed(() => {
    if (!isSectionVisible('entry')) return '';
    return isAnimated.value ? introFor(designId.value, entryType.value, entryDesign.value) : entryType.value;
  });

  function applyVariant(number) {
    const look = lookOfVariant(designId.value, number);
    if (!look) return;
    rootBg.value = look.rootBg;
    Object.assign(palette, look.palette);
    Object.assign(cardStyle, look.cardStyle);
    Object.assign(buttonStyle, look.buttonStyle);
    markDirty();
  }

  /** An opening picked in the editor; it plays once, to be seen. */
  async function pickEntry(id) {
    if (!id) {
      setSectionShown('entry', false);
      return;
    }
    if (!isSectionVisible('entry')) setSectionShown('entry', true);
    onEntryChange(isAnimated.value ? { type: INTRO_ENTRY_TYPE, design: id } : { type: id, design: '' });
    // The same one again: closed first, so it starts over.
    showEntry.value = false;
    await nextTick();
    showEntry.value = true;
  }

  /* ---- Undo / redo (INV-801) ----------------------------------------- */
  // After undo / redo the colours on screen may be another theme's (or none):
  // the theme marked chosen follows them, and a typed code not applied goes.
  function paletteNameFor() {
    const same = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();
    const match = THEME_PALETTES.find((p) => same(p.rootBg, rootBg.value) && same(p.accent, palette.accent)
      && same(p.secondary, palette.secondary) && same(p.text, palette.text));
    return match ? match.name : '';
  }

  onHistoryRestored((step) => {
    if (!step.keys.includes('colors')) return;
    activePaletteName.value = paletteNameFor();
    for (const k of Object.keys(hexDrafts)) delete hexDrafts[k];
    for (const k of Object.keys(hexErrors)) hexErrors[k] = false;
  });

  // Ctrl/⌘+Z and Ctrl/⌘+Shift+Z (Ctrl+Y). Not while typing in a field — that
  // field's own undo is the browser's — and not while a dialog asks something.
  function onHistoryKeydown(e) {
    if (!isEditMode.value || e.defaultPrevented || isTextEditingTarget(e.target)) return;
    if (leavePrompt.open || authGateOpen.value || resumeMode.value === 'choose') return;
    const action = historyShortcut(e);
    if (!action) return;
    e.preventDefault();
    if (action === 'undo') undoEdit();
    else redoEdit();
  }
  onMounted(() => window.addEventListener('keydown', onHistoryKeydown));
  onBeforeUnmount(() => window.removeEventListener('keydown', onHistoryKeydown));

  function resetToOriginal() {
    applyThemePalette(ORIGINAL_PALETTE);
    Object.assign(fonts, { ...preset.value.fonts });
    heroFamily.value = preset.value.family;
    scheduleFamily.value = preset.value.family;
    storyFamily.value = preset.value.family;
    markDirty();
  }

  // --- Individual color overrides ---
  const individualColorFields = computed(() => [
    { key: 'rootBg', label: t('editSection.background') || 'Background', value: rootBg.value },
    { key: 'accent', label: t('editSection.accentColor') || 'Accent', value: palette.accent },
    { key: 'secondary', label: t('editSection.secondaryColor') || 'Secondary', value: palette.secondary },
    { key: 'text', label: t('editSection.textColor') || 'Text', value: palette.text },
    { key: 'cardBg', label: t('editSection.cardBg') || 'Cards', value: cardStyle.cardBg },
    { key: 'sectionBg', label: t('editSection.sectionBg') || 'Sections', value: cardStyle.sectionBg },
  ]);

  function hexLuminance(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const toLinear = (c) => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  }

  function isDarkColor(hex) {
    return hex && hex.startsWith('#') && hex.length >= 7 && hexLuminance(hex) < 0.2;
  }

  // INV-503: a typed hex is checked and, when wrong, said so next to the field.
  const colorInputId = (key) => `color-field-${key}`;
  const paletteHeadingId = 'palette-heading';

  function onHexChange(key, raw) {
    const value = (raw || '').trim();
    if (!parseHex(value)) {
      hexErrors[key] = true;
      return;
    }
    hexErrors[key] = false;
    delete hexDrafts[key];
    onIndividualColorChange(key, value);
  }

  // What guests read on the colours as they are now (the cards as drawn).
  const colorContrastChecks = computed(() => readabilityChecks({
    text: palette.text,
    rootBg: rootBg.value,
    sectionBg: cardStyle.sectionBg,
    cardBg: contrastCardBg.value,
    buttonText: buttonStyle.text,
    buttonBg: buttonStyle.bg,
  }).map((c) => ({ ...c, label: t('editSection.a11y.pairs.' + c.key) })));

  function onIndividualColorChange(key, value) {
    if (!value || !value.startsWith('#')) return;
    delete hexDrafts[key];
    hexErrors[key] = false;
    activePaletteName.value = '';
    if (key === 'rootBg') {
      rootBg.value = value;
      // Auto-adjust text color for dark/light backgrounds
      if (isDarkColor(value)) {
        palette.text = '#F7F2E8';
        buttonStyle.text = '#111111';
      } else if (hexLuminance(value) > 0.5) {
        palette.text = '#1f2937';
        buttonStyle.text = '#ffffff';
      }
    }
    else if (key === 'cardBg') cardStyle.cardBg = value;
    else if (key === 'sectionBg') cardStyle.sectionBg = value;
    else palette[key] = value;
    markDirty();
  }


  // The story fields this design shows. A ready-made design has its own
  // (OUR_STORY_FIELD_CONFIG, by design id — `preset` is a computed ref, so
  // `preset.id` never found it); the builder's follow its story layout.
  const storyFieldConfig = computed(() =>
    (!isBuilder.value && OUR_STORY_FIELD_CONFIG[designId.value])
      || STORY_FIELD_CONFIGS[storyFamily.value]
      || STORY_FIELD_CONFIGS.coastal
  );

  const STORY_MAX_ITEMS_BUILDER = { parisian: 1 };
  const storyMaxItems = computed(() =>
    isBuilder.value ? (STORY_MAX_ITEMS_BUILDER[storyFamily.value] || 0) : 0
  );

  return {
    editLayoutRef, preset, designId, isBuilder, isGuestPreview,
    titleMode, asksAge, weddingTimeValue,
    previewDevice, setPreviewPrivate, previewNotes, editFromPreview,
    previewChecks, onPreviewCheck, checksReturn, previewNext, previewCanSave, onPreviewNext,
    showStepper, infoFocus, creationSteps, goToStep, infoInvalidFields,
    switchDesigns, designsLoading, designsError, designSwitching, designAnnouncement,
    loadDesigns, onDesignSwitchOpen, currentDesignName, switchDesign, hiddenContent,
    notPublishedYet, designNeedsPackage, goToPackages,
    storyImageMax, COLLAGE_MAX, photoSlot, collageOwnCount,
    THEME_PALETTES, activePaletteName, hexDrafts, hexErrors, applyThemePalette, resetToOriginal,
    individualColorFields, colorInputId, paletteHeadingId, onHexChange, colorContrastChecks, onIndividualColorChange,
    HERO_FAMILY_OPTIONS, DETAILS_FAMILY_OPTIONS, SCHEDULE_FAMILY_OPTIONS, STORY_FAMILY_OPTIONS,
    storyFieldConfig, storyMaxItems,
    isAnimated, animatedVariants, animatedVariant, applyVariant, entryOptions, currentEntry, pickEntry,
  };
}
