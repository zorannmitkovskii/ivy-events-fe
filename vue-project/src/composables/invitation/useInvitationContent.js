import { normalizeEntry } from '@/config/entryCatalog.js';
import { trackOfTheme } from '@/config/musicTracks.js';
import { signOfTheme } from '@/config/signLooks.js';
import { ref, computed, watch } from 'vue';
import { mediaService } from '@/services/media.service';
import { buildMapUrl } from '@/utils/invitation';
import { createInvitationPhotos } from '@/composables/useInvitationPhotos';
import { isAuthenticated } from '@/services/auth.service';
import { onboardingStore, setEventDetails } from '@/store/onboarding.store';
import {
  basicsToInvitationInfo, hasBasics, usesCoupleNames, rsvpReplyByDate,
  normalizeBasics, epochToZonedWallClock, isValidTimeZone,
} from '@/utils/eventBasics';
import { EventDetailTypeSortOrder } from '@/enums/EventDetailType';
import { isUnsavedExample, withoutUnsavedExamples } from '@/utils/creationSteps';
import { exampleText } from '@/config/designPresets/exampleTexts.js';
import { companyInfoOf } from '@/utils/companyInfo';
import { ageOf } from '@/utils/celebratedAge';
import { schoolInfoOf } from '@/utils/schoolInfo';
import { DESIGN_PRESETS } from '@/config/designPresets/index.js';
import { BUILDER_DESIGN_ID } from '@/utils/designSwitch';

/**
 * The invitation's content (TD-06 §9): the event's data and its loading,
 * the photos, the couple's details, and the editor's lists drawn into the
 * invitation.
 *
 * @param ctx the invitation's shared context (useWeddingInvitation)
 */
export function createInvitationContent(ctx) {
  const {
    t, locale, route, router, preset,
    eventId, eventLoad, eventReadError, fetchData, localized, formatDate, formatDateFull, formatTime,
    isEditMode, markDirty, openModal, refreshCallback, editEventId,
    agenda, eventDetails, ourStory,
    handleEventDetailDelete, handleAgendaDelete, handleOurStoryDelete,
    config, rsvpConfig, backendData, serverStoryImageCount, showAgenda, showOurStory,
    entryType, entryDesign, loadSectionState,
  } = ctx;
  const dc = preset.defaultConfig || {};
  // INV-403: the latest read of the event; a save of an existing event waits for it.
  let eventLoadPromise = Promise.resolve();

  /* ---- isPrivate computed ---------------------------------------- */
  const isPrivate = computed(() =>
    route.query.isPrivate === 'true' ||
    route.name === 'weddingInvitationPrivate' ||
    route.path.endsWith('/private')
  );

  /* ---- A design's own demo (TD-07 §11.2) -------------------------- */
  // The page opened from the catalogue or a design link, with no event and
  // not being edited: it shows the design with its whole demo (story,
  // programme), so a couple sees what the design can be. A draft's "preview
  // as guest" (?preview=1 without embed) is not a demo: it shows only what
  // guests would get (INV-602).
  const isDesignDemo = computed(() =>
    !isEditMode.value && !eventId && !editEventId.value &&
    (route.query.preview !== '1' || route.query.embed === '1'));

  /* ---- RSVP line the guests read (INV-401) ------------------------ */
  // "Please respond by …" above the form follows what is entered now: the
  // RSVP deadline, else 14 days before the event's date — in the editor's
  // preview and on the public invitation alike, so they cannot differ.
  const serverRsvpDeadline = ref('');
  function refreshRsvpMessage() {
    const by = rsvpReplyByDate(rsvpConfig.deadline || serverRsvpDeadline.value, config.weddingDateTime);
    // Noon, so the shown day does not move with the viewer's offset.
    config.rsvpMessage = by ? t('invitation.rsvpSubtitle', { date: formatDate(`${by}T12:00:00`) }) : '';
  }
  watch(
    [() => rsvpConfig.deadline, () => config.weddingDateTime, serverRsvpDeadline, locale],
    refreshRsvpMessage,
    { immediate: true },
  );

  /* ---- Hero event data computed ---------------------------------- */
  const heroEventData = computed(() => ({
    heroImageUrl: config.heroPhotoUrl || '',
  }));

  /* ---- Photos (INV-403) ------------------------------------------- */
  // Every photo slot — hero, story, collage — and what each picked photo is
  // in: checked, waiting, uploading with the save, saved or failed. A change
  // to any slot is a change to save (before, story and collage slot picks did
  // not count as one, so an existing event's autosave left them out).
  // Autosave sends the photos of a kind only when they changed since the
  // last successful save; the server keeps the stored images otherwise.
  const photos = createInvitationPhotos({
    onChange: () => markDirty(),
    serverBacked: () => isAuthenticated() && !!editEventId.value,
  });
  const heroFallback = dc.heroPhotoUrl || '';
  const usablePicks = (name) => {
    const g = photos.groups[name];
    return Object.keys(g.picks).map(Number).sort((a, b) => a - b).map((i) => g.picks[i])
      .filter((p) => p.file && p.status !== 'invalid' && p.status !== 'checking');
  };
  // The files waiting to be saved (read-only views of the slots).
  const heroFile = computed(() => usablePicks('hero')[0]?.file || null);
  const ourStoryFiles = computed(() => usablePicks('story').map((p) => p.file));
  const collageFiles = computed(() => usablePicks('collage').map((p) => p.file));

  function showHeroPreview() {
    config.heroPhotoUrl = photos.previewUrl('hero', 0, '') || heroFallback;
  }

  /** A photo chosen for a slot. Returns why it was refused, or null. */
  function pickPhoto(name, index, file) {
    const problem = photos.pick(name, index, file);
    if (name === 'hero') showHeroPreview();
    return problem;
  }

  /** Takes a photo out of a slot (a pick is dropped; a saved one goes with the next save). */
  function removePhoto(name, index) {
    photos.remove(name, index);
    if (name === 'hero') showHeroPreview();
  }

  function restorePhoto(name, index) {
    photos.restore(name, index);
    if (name === 'hero') showHeroPreview();
  }

  /** The browser could not draw a picked photo: it is refused, never shown as saved. */
  function brokenPhoto(name, index) {
    photos.markBroken(name, index);
    if (name === 'hero') showHeroPreview();
  }

  /* ================================================================ */
  /*  Time-parsing helper                                             */
  /* ================================================================ */

  /** An item after midnight belongs to the same evening: it comes last. */
  const minutesOf = (item) => parseTimeToMinutes(item.time || item.startTime || '') + (item.nextDay ? 24 * 60 : 0);

  function parseTimeToMinutes(str) {
    if (!str) return 0;
    const m = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!m) return 0;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const p = m[3]?.toUpperCase();
    if (p === 'PM' && h !== 12) h += 12;
    if (p === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  }

  /* ================================================================ */
  /*  Event handlers                                                  */
  /* ================================================================ */

  function onHeroChange(data) {
    if (data.heroFile) {
      // A refused file is not drawn (INV-403); a good one shows at once.
      const problem = photos.pick('hero', 0, data.heroFile, { url: data.heroImageUrl });
      if (!problem && data.heroImageUrl) config.heroPhotoUrl = data.heroImageUrl;
      else showHeroPreview();
      return;
    }
    if (data.heroImageUrl) config.heroPhotoUrl = data.heroImageUrl;
    markDirty();
  }

  // True once the names/date/place are the user's own (typed here, or restored
  // from their draft or onboarding basics) rather than a design's demo text.
  const basicsKnown = ref(false);

  function onInfoChange(data) {
    basicsKnown.value = true;
    if (data.celebratedAge !== undefined) config.celebratedAge = ageOf(data.celebratedAge);
    if (data.brideName !== undefined) config.brideName = data.brideName;
    if (data.groomName !== undefined) config.groomName = data.groomName;
    // Date and time are the wall clock where the event is (INV-104); kept
    // together so changing one does not drop the other.
    if (data.date || data.time) {
      const date = data.date || (config.weddingDateTime || '').slice(0, 10);
      const time = data.time !== undefined ? data.time : (config.weddingDateTime || '').slice(11, 16);
      if (date) setWallClock(date, time);
    }
    if (data.timezone && isValidTimeZone(data.timezone)) config.eventTimezone = data.timezone;
    if (data.location) {
      const loc = data.location;
      if (loc.name) config.venue = loc.name;
      // An emptied address is empty — never the previous one, nor the design's demo.
      if (loc.address !== undefined) config.location = loc.address || '';
      config.locationLat = loc.lat || null;
      config.locationLng = loc.lng || null;
      const mapUrl = buildMapUrl({ latitude: loc.lat, longitude: loc.lng });
      if (mapUrl) {
        config.locationMapUrl = mapUrl;
        config.heroMapUrl = mapUrl;
      }
    }
    markDirty();
  }

  /** Sets the start as "YYYY-MM-DDTHH:mm:00" in the event's zone, and the display strings. */
  function setWallClock(date, time) {
    const iso = `${date}T${time || '00:00'}:00`;
    config.weddingDateTime = iso;
    config.weddingDate = formatDateFull(iso);
    config.weddingTime = time ? formatTime(iso) : '';
  }

  function onCompanyChange(info) {
    config.companyInfo = companyInfoOf(info);
    markDirty();
  }

  function onSchoolChange(info) {
    config.schoolInfo = schoolInfoOf(info);
    markDirty();
  }

  function onRsvpChange(cfg) {
    Object.assign(rsvpConfig, cfg);
    markDirty();
  }

  /* ---- CRUD handlers --------------------------------------------- */

  function onDetailsAdd() {
    openModal('eventDetail');
  }
  function onDetailsEdit(item) {
    openModal('eventDetail', item);
  }
  async function onDetailsDelete(id, original) {
    await handleEventDetailDelete(id, original);
  }

  function onAgendaAdd() {
    openModal('agendaItem');
  }
  function onAgendaEdit(item) {
    openModal('agendaItem', item);
  }
  // Re-read only an event's list: a draft has no server list, and the
  // onboarding store may point at another event (INV-402).
  async function onAgendaDelete(id, original) {
    await handleAgendaDelete(id, original);
    if (id && isAuthenticated() && editEventId.value) agenda.loadAgenda();
  }

  function onOurStoryAdd() {
    openModal('ourStoryItem');
  }
  function onOurStoryEdit(item) {
    openModal('ourStoryItem', item);
  }
  async function onOurStoryDelete(id, original) {
    await handleOurStoryDelete(id, original);
    if (id && isAuthenticated() && editEventId.value) ourStory.loadStories();
  }

  /* ================================================================ */
  /*  Backend data application                                        */
  /* ================================================================ */

  const ceremonyOf = (list) => list.find((d) => d.type === 'CHURCH' || d.type === 'REGISTRATION');
  const receptionOf = (list) => list.find((d) => d.type === 'RECEPTION');

  /**
   * The event's own details on the ceremony and reception cards. One it does
   * not have is left out: the design's example time ("16:00") next to a real
   * reception would be read as the event's.
   */
  const detailFields = (key, item) => ({
    [`${key}Date`]:   item?.eventDate || '',
    [`${key}Time`]:   item?.time || '',
    [`${key}Venue`]:  item ? t('detailTypes.' + item.type) : '',
    [`${key}MapUrl`]: item ? buildMapUrl(item.location) : '',
  });
  const cardFields = (list) => ({
    ...detailFields('ceremony', ceremonyOf(list)),
    ...detailFields('reception', receptionOf(list)),
  });
  function drawDetails(sorted) {
    // Only a place or a countdown entered: the cards stay as they were.
    if (!ceremonyOf(sorted) && !receptionOf(sorted)) return;
    Object.assign(config, cardFields(sorted));
  }

  // INV-602: the guest preview draws what guests get — an example that is
  // only on the editor's screen (an existing event's empty section, INV-401)
  // is never saved, so it is not drawn there.
  const forGuests = (items, section) =>
    (isEditMode.value || isDesignDemo.value ? items : withoutUnsavedExamples(items, section));

  // The event's details as guests get them, in the order of their types.
  const guestDetails = computed(() => {
    const listed = eventDetails.items.value;
    const items = listed.length ? forGuests(listed, 'eventDetails') : backendData.value?.weddingDetails || [];
    return [...items].sort(
      (a, b) => (EventDetailTypeSortOrder[a.type] || 99) - (EventDetailTypeSortOrder[b.type] || 99)
    );
  });

  /**
   * The ceremony and the reception as a list, for a design that draws a card
   * for each entry (Elegant Chateau). Guests get only what was entered; the
   * design's example times are for its demo and the editor.
   */
  const detailCards = computed(() => {
    const items = guestDetails.value;
    return [[ceremonyOf(items), 'heart'], [receptionOf(items), 'drinks']]
      .filter(([item]) => item)
      .map(([item, icon]) => ({
        icon,
        title: t('detailTypes.' + item.type),
        eventDate: item.eventDate || '',
        time: item.time || '',
        mapUrl: buildMapUrl(item.location),
      }));
  });

  // The organiser's preview of an event not published yet still shows the
  // example times: it asks above the invitation to change, confirm or hide them.
  const asksAboutExamples = computed(() =>
    route.query.preview === '1' && !route.query.approval && ['DRAFT', 'PENDING'].includes(backendData.value?.event?.status || 'DRAFT'));

  /** The ceremony and reception cards of the other designs: never an example time for guests. */
  const shownDetails = computed(() =>
    (isEditMode.value || isDesignDemo.value || asksAboutExamples.value ? config : cardFields(guestDetails.value)));

  function applyBackendData(data) {
    const ev = data.event;
    if (!ev) return;

    showAgenda.value   = ev.showAgenda ?? true;
    showOurStory.value = ev.showOurStory ?? true;

    if (ev.coupleNames?.bride) config.brideName = ev.coupleNames.bride;
    if (ev.coupleNames?.groom) config.groomName = ev.coupleNames.groom;
    if (ev.heroImageUrl) config.heroPhotoUrl = ev.heroImageUrl;
    photos.setServer('hero', ev.heroImageUrl ? [ev.heroImageUrl] : []);

    if (ev.date) {
      config.weddingDateTime = ev.date;
      config.weddingDate = formatDateFull(ev.date);
      config.weddingTime = formatTime(ev.date);
    }
    // INV-104: the start is an instant; shown as the wall clock in the
    // event's own zone, whatever zone the viewer's browser is in.
    if (isValidTimeZone(ev.timezone)) config.eventTimezone = ev.timezone;
    if (ev.startDate) {
      const wall = epochToZonedWallClock(ev.startDate, config.eventTimezone);
      if (wall) setWallClock(wall.slice(0, 10), wall.slice(11, 16));
    }

    config.companyInfo = companyInfoOf(data.companyInfo);
    config.celebratedAge = ageOf(data.celebratedAge);
    config.schoolInfo = schoolInfoOf(data.schoolInfo);

    const subtitle = localized(ev.messageI18n, ev.message);
    if (subtitle) config.heroLabel = subtitle;

    if (data.location) {
      const loc = data.location;
      if (loc.venueName) config.venue = loc.venueName;
      const addressStr = [loc.city, loc.country].filter(Boolean).join(', ') || loc.address || '';
      // The event's place without an address shows none: the design's demo
      // ("Malibu, California") under a real venue would be read as its address.
      config.location = addressStr;
      const mapUrl = buildMapUrl(loc);
      if (mapUrl) {
        config.locationMapUrl = mapUrl;
        config.heroMapUrl = mapUrl;
      }
    }

    // Event Details -> ceremony / reception / location cards
    if (Array.isArray(data.weddingDetails) && data.weddingDetails.length) {
      const sorted = [...data.weddingDetails].sort(
        (a, b) => (EventDetailTypeSortOrder[a.type] || 99) - (EventDetailTypeSortOrder[b.type] || 99)
      );
      drawDetails(sorted);
    }

    // INV-402: on the invitation guests open, an event without a programme or
    // a story has none — not the design's demo entries. (The editor shows its
    // own items, so it keeps what its lists put there.)
    const guestView = !isEditMode.value;

    // Agenda -> schedule timeline
    if (Array.isArray(data.agenda) && (data.agenda.length || guestView)) {
      const sorted = [...data.agenda].sort(
        (a, b) => minutesOf(a) - minutesOf(b)
      );
      config.scheduleEvents = sorted.map((a) => {
        const time = a.time || a.startTime || '';
        const parts = time.match(/^(\d+:\d+)\s*(AM|PM)?$/i);
        const typeKey = a.agendaType || a.type || '';
        const timeValue = parts ? parts[1] : time;
        const timePeriod = parts ? (parts[2] || '') : '';
        return {
          time:        timePeriod ? `${timeValue} ${timePeriod}` : timeValue,
          timeValue,
          timePeriod,
          type:        typeKey,
          title:       typeKey ? t('agenda.types.' + typeKey) : (a.description || ''),
          description: typeKey ? a.description || '' : '',
        };
      });
    }

    // Our Story
    const ourStoryImages = Array.isArray(data.ourStoryImages) ? data.ourStoryImages : [];
    serverStoryImageCount.value = ourStoryImages.length;
    photos.setServer('story', ourStoryImages);
    if (Array.isArray(data.ourStory) && (data.ourStory.length || guestView)) {
      config.stories = data.ourStory.map((s, i) => {
        const desc = localized(s.descriptionI18n, s.description);
        const storyType = s.storyType || s.type || '';
        const hideTitle = s.showTitle === false;
        const title = hideTitle ? '' : (storyType ? t('storyTypes.' + storyType) : localized(s.titleI18n, s.title));
        return {
          imageUrl:    ourStoryImages[i] || s.imageUrl || '',
          date:        s.date || '',
          title,
          description: desc,
          text:        desc,
        };
      });
      // Parisian uses paragraphs format
      const isBuilderRoute = (route.params.design || route.query.design) === 'my-wedding';
      config.storyParagraphs = config.stories
        .map(s => {
          // Builder: description only (no title prefix)
          if (isBuilderRoute) return s.description || '';
          return s.title && s.description ? `${s.title} — ${s.description}` : s.description || s.title || '';
        })
        .filter(Boolean);
    }
    /*
      The story photo grid, from wherever the couple's pictures actually are.

      There are two stores and this only ever read one. `ourStoryImages` is the
      invitation-level list (uploaded through the "Story Images" panel); a
      picture attached to a single chapter lives on that chapter instead, as
      `ourStory[].imageUrl`. A couple who used the second one had
      `config.storyPhotos` left holding the four Unsplash placeholders the
      config ships with — and `StoryChapters` prefers `photos` over the
      chapters' own images, so the placeholders won and the real pictures were
      never reached. The editor showed them, because it builds its slots from
      the API list directly.

      Derived from `data`, never from `config.stories`: those are still the
      demo chapters when the event has none, and reading them back would put
      the placeholders straight back in.
    */
    const storyImagesOnEntries = Array.isArray(data.ourStory)
      ? data.ourStory.map((s) => s.imageUrl).filter(Boolean)
      : [];
    const storyPhotoUrls = ourStoryImages.length ? ourStoryImages : storyImagesOnEntries;

    if (storyPhotoUrls.length) {
      config.storyPhotos = storyPhotoUrls.map((url, i) => ({ url, alt: `Photo ${i + 1}` }));
      // Assigned outright, not "only if empty". The default is a placeholder
      // URL, so it is never empty and that guard never fired — the same trap
      // `refreshAllData` already works around for `heroPhotoUrl` by blanking
      // it before this runs.
      config.storyImageUrl = storyPhotoUrls[0];
    }

    // Collage/gallery photos from backend
    const collageImages = Array.isArray(data.collageImages) ? data.collageImages : [];
    photos.setServer('collage', collageImages);
    if (collageImages.length) {
      config.galleryPhotos = collageImages.map((url, i) => ({ url, alt: `Photo ${i + 1}` }));
    }

    // RSVP
    // The line itself is worked out by refreshRsvpMessage (INV-401) from the
    // deadline, else the event's date.
    serverRsvpDeadline.value = ev.rsvpDeadline || '';

    // ---- Apply saved theme/config from public endpoint ----
    // TD-06 О1: a saved look (colours, fonts, opening animation) for every
    // design; an invitation without one keeps the design's own. The section
    // families are the builder's ("my-wedding") only.
    const currentDesign = route.params.design || route.query.design;
    const applyDesign = currentDesign === 'my-wedding';
    const savedFor = data.invitationName || data.invitation?.invitationName || null;
    const ownLook = applyDesign || !savedFor || savedFor === currentDesign;
    if (data.theme && ownLook) ctx.applySavedLook(data.theme, { families: applyDesign });
    if (data.theme) {
      ctx.musicTrack.value = trackOfTheme(data.theme);
      ctx.signLook.value = signOfTheme(data.theme);
      ctx.scratchDate.value = data.theme.scratchDate === true;
    }

    if (data.rsvpConfig) Object.assign(rsvpConfig, data.rsvpConfig);

    if (data.entry && ownLook) {
      // An opening saved before TD-07 is drawn as the nearest one of today's.
      if (data.entry.type) ({ type: entryType.value, design: entryDesign.value } = normalizeEntry(data.entry));
    }

    if (data.sectionOrder) {
      const order = Object.entries(data.sectionOrder)
        .sort(([, a], [, b]) => a - b)
        .map(([k]) => k);
      loadSectionState({
        order,
        visibility: data.sectionVisibility || {},
        layouts:    data.sectionLayouts || {},
      });
    }
  }

  /* ================================================================ */
  /*  Gallery images                                                  */
  /* ================================================================ */

  async function loadGalleryImages() {
    // A version to approve shows what was sent with it, not the photos of today.
    if (!eventId || route.query.approval) return;
    try {
      const raw = await mediaService.list(eventId, { page: 0, size: 30 });
      const items = Array.isArray(raw?.content) ? raw.content : Array.isArray(raw) ? raw : [];
      const imageUrls = items
        .filter((m) => m.fileType?.startsWith('image'))
        .map((m) => m.fileUrl || m.url)
        .filter(Boolean);
      if (!imageUrls.length) return;

      if (!config.heroPhotoUrl) {
        config.heroPhotoUrl = imageUrls[0];
      }

      if (!config.galleryPhotos.length) {
        config.galleryPhotos = imageUrls.slice(0, 6).map((url, i) => ({ url, alt: `Photo ${i + 1}` }));
      }
    } catch (e) {
      console.error('Gallery fetch failed:', e);
    }
  }

  /* ================================================================ */
  /*  Refresh all data                                                */
  /* ================================================================ */

  function refreshAllData() {
    const run = readEvent();
    eventLoadPromise = run.then(() => {}, () => {});
    return run;
  }

  /**
   * Guests see the design the event was saved with, whatever the address says:
   * a link sent before a change of design, or an address typed by hand.
   */
  async function goToSavedDesign(data) {
    if (!eventId || isEditMode.value || route.query.preview === '1') return false;
    const saved = String(data?.invitationName || '').split('/').filter(Boolean).pop() || '';
    if (saved === route.params.design || !(saved === BUILDER_DESIGN_ID || Object.hasOwn(DESIGN_PRESETS, saved))) return false;
    const failure = await router.replace({ name: route.name, params: { ...route.params, design: saved }, query: route.query });
    return !failure;
  }

  async function readEvent() {
    // INV-403: once read, the event's data stays on screen even if a later
    // re-read fails; until then a failed read stops every save of it.
    if (eventId && eventLoad.value !== 'loaded') eventLoad.value = 'loading';
    eventReadError.value = null;
    const data = await fetchData(goToSavedDesign);
    if (data) {
      backendData.value = data;
      const defaultHero = config.heroPhotoUrl;
      config.heroPhotoUrl = '';
      applyBackendData(data);
      await loadGalleryImages();
      if (!config.heroPhotoUrl) config.heroPhotoUrl = defaultHero;
      if (eventId) eventLoad.value = 'loaded';
    } else if (eventId && eventLoad.value !== 'loaded') {
      // A failed request; a successful answer without a body is an event
      // with nothing to show (as for the sections, INV-402), not a failure.
      eventLoad.value = eventReadError.value ? 'failed' : 'loaded';
    }
  }

  /** Reads the event again after a failed read ("Load again"). */
  async function reloadEvent() {
    await refreshAllData();
    return eventLoad.value !== 'failed';
  }

  refreshCallback.value = refreshAllData;

  /* ================================================================ */
  /*  Draft load                                                      */
  /* ================================================================ */

  // The couple's details typed in the editor. Kept with the local draft so a
  // reload restores them, not just the colours (IVY-INV-301).
  function draftInfo() {
    return {
      brideName:       config.brideName,
      groomName:       config.groomName,
      weddingDateTime: config.weddingDateTime,
      eventTimezone:   config.eventTimezone,
      venue:           config.venue,
      location:        config.location,
      locationLat:     config.locationLat,
      locationLng:     config.locationLng,
      locationMapUrl:  config.locationMapUrl,
      heroLabel:       config.heroLabel,
      companyInfo:     config.companyInfo,
      celebratedAge:   config.celebratedAge,
      schoolInfo:      config.schoolInfo,
    };
  }

  /**
   * The basics typed in the editor, mirrored into the onboarding store so the
   * design picker shows the same names, date and place (INV-104).
   */
  function mirrorBasicsToOnboarding() {
    // Demo names of a design nobody personalised are not the user's basics.
    if (!basicsKnown.value) return;
    const couple = usesCoupleNames(onboardingStore.selectedCategory);
    const previous = normalizeBasics(onboardingStore.eventDetails);
    const wall = config.weddingDateTime || '';
    setEventDetails({
      ...previous,
      brideName: couple ? config.brideName || '' : previous.brideName,
      groomName: couple ? config.groomName || '' : previous.groomName,
      title:     couple ? previous.title : config.brideName || '',
      date:      /^\d{4}-\d{2}-\d{2}/.test(wall) ? wall.slice(0, 10) : previous.date,
      time:      /T\d{2}:\d{2}/.test(wall) ? wall.slice(11, 16) : previous.time,
      timezone:  config.eventTimezone || previous.timezone,
      location:  { name: config.venue || '', address: config.location || '' },
    });
  }

  /**
   * The couple's details kept with the local draft (IVY-INV-301), back in the
   * editor: from loadThemeFromDraft (useInvitationLook) for a guest or a new
   * event not created yet.
   */
  function restoreDraftInfo(theme) {
    // The draft's own info, else the basics entered before the design was
    // chosen (INV-104) — either way the user's names, not the demo couple.
    const basics = onboardingStore.eventDetails;
    const category = onboardingStore.selectedCategory;
    const info = theme?.info || (hasBasics(basics, category) ? basicsToInvitationInfo(basics, category) : null);
    if (info) {
      basicsKnown.value = true;
      if (info.brideName) config.brideName = info.brideName;
      // A title-only event has no second name; an empty one is deliberate.
      if (info.groomName !== undefined) config.groomName = info.groomName || '';
      if (isValidTimeZone(info.eventTimezone)) config.eventTimezone = info.eventTimezone;
      if (info.weddingDateTime) {
        config.weddingDateTime = info.weddingDateTime;
        config.weddingDate = formatDateFull(info.weddingDateTime);
        config.weddingTime = formatTime(info.weddingDateTime);
      }
      if (info.venue) config.venue = info.venue;
      // The address is optional (INV-104): left empty with a real venue it stays
      // empty, or the design's demo address would be saved as the person's.
      if (info.venue || info.location) config.location = info.location || '';
      if (info.locationLat != null) config.locationLat = info.locationLat;
      if (info.locationLng != null) config.locationLng = info.locationLng;
      if (info.locationMapUrl) {
        config.locationMapUrl = info.locationMapUrl;
        config.heroMapUrl = info.locationMapUrl;
      }
      if (info.heroLabel) config.heroLabel = info.heroLabel;
      if (info.companyInfo) config.companyInfo = companyInfoOf(info.companyInfo);
      if (info.celebratedAge !== undefined) config.celebratedAge = ageOf(info.celebratedAge);
      if (info.schoolInfo) config.schoolInfo = schoolInfoOf(info.schoolInfo);
    }
  }

  /**
   * The watchers that draw the editor's lists into the invitation.
   * Registered by useWeddingInvitation at their place in the setup order.
   */
  function watchEditorLists() {
    // Sync composable items -> config so preview updates after CRUD
    watch(() => eventDetails.items.value, (items) => {
      if (!items.length) return;
      // Deduplicate by id + type combo
      const seen = new Set();
      const unique = items.filter(d => {
        const key = d.id || `${d.type}_${d.time}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const sorted = [...unique].sort(
        (a, b) => (EventDetailTypeSortOrder[a.type] || 99) - (EventDetailTypeSortOrder[b.type] || 99)
      );
      drawDetails(sorted);
    }, { deep: true });

    // The design's example is written in Macedonian; shown in the page's
    // language, never changed in the list. What a person wrote stays as it is.
    const descriptionOf = (item, section) =>
      (isUnsavedExample(item, section) ? exampleText(item.description, locale.value) : item.description) || '';

    watch(() => [agenda.items.value, isEditMode.value, isDesignDemo.value, locale.value], ([all]) => {
      const items = forGuests(all, 'agenda');
      // INV-402: an emptied programme is empty in the preview too — not the
      // design's demo schedule.
      if (!items.length) { config.scheduleEvents = []; return; }
      // Deduplicate by id + type+time combo
      const seen = new Set();
      const unique = items.filter(a => {
        const key = a.id || `${a.type || a.agendaType}_${a.time || a.startTime}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const sorted = [...unique].sort(
        (a, b) => minutesOf(a) - minutesOf(b)
      );
      config.scheduleEvents = sorted.map(a => {
        const time = a.time || a.startTime || '';
        const parts = time.match(/^(\d+:\d+)\s*(AM|PM)?$/i);
        const typeKey = a.agendaType || a.type || '';
        const timeValue = parts ? parts[1] : time;
        const timePeriod = parts ? (parts[2] || '') : '';
        return {
          time:        timePeriod ? `${timeValue} ${timePeriod}` : timeValue,
          timeValue,
          timePeriod,
          type:        typeKey,
          title:       typeKey ? t('agenda.types.' + typeKey) : descriptionOf(a, 'agenda'),
          description: typeKey ? descriptionOf(a, 'agenda') : '',
        };
      });
    }, { deep: true });

    // The story photos the editor read with the story (INV-403: the slots).
    watch(() => ourStory.images?.value, (images) => {
      if (isEditMode.value && Array.isArray(images)) photos.setServer('story', images);
    });

    // Default placeholder images for stories (saved on init before watchers run)
    const _defaultStoryImages = config.stories.map(s => s.imageUrl);

    watch(() => [ourStory.items.value, isEditMode.value, isDesignDemo.value, locale.value], ([all]) => {
      const items = forGuests(all, 'ourStory');
      if (!items.length) { config.stories = []; config.storyParagraphs = []; return; }
      config.stories = items.map((s, i) => {
        const desc = descriptionOf(s, 'ourStory');
        const sType = s.storyType || s.type || '';
        const hideTitle = s.showTitle === false;
        const title = hideTitle ? '' : (sType ? t('storyTypes.' + sType) : (s.title || ''));
        return {
          imageUrl:    s.imageUrl || _defaultStoryImages[i] || '',
          date:        s.storyDate || s.date || '',
          title,
          description: desc,
          text:        desc,
        };
      });
      // Parisian uses paragraphs format: title + description per story
      config.storyParagraphs = config.stories
        .map(s => s.title && s.description ? `${s.title} — ${s.description}` : s.description || s.title || '')
        .filter(Boolean);
    }, { deep: true });
  }

  return {
    isPrivate, isDesignDemo, detailCards, shownDetails, serverRsvpDeadline, refreshRsvpMessage, heroEventData,
    photos, heroFile, ourStoryFiles, collageFiles, showHeroPreview,
    pickPhoto, removePhoto, restorePhoto, brokenPhoto,
    parseTimeToMinutes,
    onHeroChange, basicsKnown, onInfoChange, setWallClock, onCompanyChange, onSchoolChange, onRsvpChange,
    onDetailsAdd, onDetailsEdit, onDetailsDelete,
    onAgendaAdd, onAgendaEdit, onAgendaDelete,
    onOurStoryAdd, onOurStoryEdit, onOurStoryDelete,
    applyBackendData, loadGalleryImages, refreshAllData, reloadEvent,
    whenEventLoaded: () => eventLoadPromise,
    draftInfo, mirrorBasicsToOnboarding, restoreDraftInfo,
    watchEditorLists,
  };
}
