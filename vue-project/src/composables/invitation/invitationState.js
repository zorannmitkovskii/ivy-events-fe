import { reactive, ref } from 'vue';
import { getFutureWeddingDate, toLocalISO } from '@/utils/date.js';
import { DEFAULT_TIMEZONE } from '@/utils/eventBasics';
import { EDITOR_DESKTOP_QUERY } from '@/composables/editorBreakpoint';
import { DEFAULT_ENTRY } from '@/config/entryCatalog.js';
import { entrySeen } from '@/utils/entrySeen';
import { companyInfoOf } from '@/utils/companyInfo';
import { schoolInfoOf } from '@/utils/schoolInfo';
import { isVideoVisit } from '@/utils/videoVisit';

/**
 * The shared state of one open invitation (TD-06 §9): created once by
 * useWeddingInvitation and handed to every part (content, look, sections,
 * save, history) through the context object.
 */
export function createInvitationState({ preset, t, isEditMode, formatDateFull, route, eventId }) {
  /* ---- Template refs & UI state ---------------------------------- */
  const rootRef = ref(null);
  const entryRef = ref(null);
  // On a phone the entry overlay covers the whole editor and hides its buttons,
  // so editing starts on the invitation itself; "Preview as guest" starts with
  // the overlay, as guests do.
  // The editor layout's own breakpoint (TD-06 §5): a phone is below it.
  const editsOnPhone = () =>
    typeof window !== 'undefined' && !!window.matchMedia && !window.matchMedia(EDITOR_DESKTOP_QUERY).matches;
  // A guest's own visit (not the editor nor a preview): one who already opened
  // this invitation goes straight in (TD-07 §7.2).
  const isGuestVisit = () => !!eventId && !isEditMode.value && route?.query?.preview !== '1' && !isVideoVisit(route);
  const showEntry = ref(!(isEditMode.value && editsOnPhone()) && !(isGuestVisit() && entrySeen(eventId)));
  const showAgenda = ref(true);
  const showOurStory = ref(true);
  const entryType = ref(preset.entryType || DEFAULT_ENTRY);
  const entryDesign = ref(preset.entryDesign || '');
  // The song (config/musicTracks.js); '' = none. The couple's, not the design's:
  // it stays when the design is switched.
  const musicTrack = ref('');
  // The couple's sign (config/signLooks.js); '' = the design's own initials.
  const signLook = ref('');
  // Guests scratch the date off to see it (theme.scratchDate).
  const scratchDate = ref(false);

  /* ---- Hero/section family (switchable in edit mode) ------------- */
  const heroFamily = ref(preset.family || 'coastal');
  const detailsFamily = ref(preset.family || 'coastal');
  const scheduleFamily = ref(preset.family || 'coastal');
  const storyFamily = ref(preset.family || 'coastal');

  /* ---- Reactive style state from preset -------------------------- */
  const rootBg = ref(preset.rootBg || '#fff');
  const palette = reactive({ ...preset.palette });
  const fonts = reactive({ ...preset.fonts });
  const buttonStyle = reactive({ ...preset.buttonStyle });
  const cardStyle = reactive({ ...preset.cardStyle });
  const spacingPreset = ref('balanced');
  const rsvpConfig = reactive({
    deadline: '', maxGuests: 5, showDietary: true, borderRadius: '8px', customQuestions: [],
  });

  /* ---- Config reactive ------------------------------------------- */
  const _futureDate = getFutureWeddingDate();
  const dc = preset.defaultConfig || {};

  const config = reactive({
    brideName:       dc.brideName       || '',
    groomName:       dc.groomName       || '',
    // The demo's date in the invitation's language too (TD-07 §11.1).
    weddingDate:     formatDateFull(toLocalISO(_futureDate, '16:00:00')),
    weddingDateTime: toLocalISO(_futureDate, '16:00:00'),
    weddingTime:     '4:00 PM',
    // The event's own zone (INV-104): date, time and the RSVP deadline are
    // the wall clock there.
    eventTimezone:   DEFAULT_TIMEZONE,
    venue:           dc.venue           || '',
    location:        dc.location        || '',
    heroPhotoUrl:    dc.heroPhotoUrl    || '',
    heroLabel:       t('invitation.youreInvited'),
    // A corporate event's company, kind, tagline and speakers: the person's own
    // only (a design's demo has its own, see useAnimatedInvitation).
    companyInfo:     companyInfoOf(null),
    // Which birthday is celebrated ('' = not entered; the demo has its own too).
    celebratedAge:   '',
    schoolInfo:      schoolInfoOf(null),
    ctaLabel:        t('invitation.rsvpNow'),
    galleryPhotos: dc.galleryPhotos || [
      { url: 'https://images.unsplash.com/photo-1519741497674-611481863552?w=400&h=400&fit=crop', alt: 'Photo 1' },
      { url: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=400&h=400&fit=crop', alt: 'Photo 2' },
      { url: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?w=400&h=400&fit=crop', alt: 'Photo 3' },
      { url: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=400&h=400&fit=crop', alt: 'Photo 4' },
      { url: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=400&h=400&fit=crop', alt: 'Photo 5' },
      { url: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=400&h=400&fit=crop', alt: 'Photo 6' },
    ],

    ceremonyDate:    '',
    ceremonyTime:    dc.ceremonyTime    || '16:00',
    ceremonyVenue:   dc.ceremonyVenue   || t('invitation.ceremony'),
    ceremonyMapUrl:  '',
    receptionDate:   '',
    receptionTime:   dc.receptionTime   || '19:00',
    receptionVenue:  dc.receptionVenue  || t('invitation.reception'),
    receptionMapUrl: '',
    heroMapUrl:      '',
    locationMapUrl:  '',

    scheduleTitle:  t('invitation.schedule'),
    scheduleEvents: dc.scheduleEvents || [
      { timeValue: '14:00', timePeriod: '', title: t('agenda.types.START_GROOM') || 'Тргнување младоженец', description: '', time: '14:00', subtitle: '' },
      { timeValue: '14:30', timePeriod: '', title: t('agenda.types.START_BRIDE') || 'Тргнување невеста', description: '', time: '14:30', subtitle: '' },
      { timeValue: '15:00', timePeriod: '', title: t('agenda.types.CHURCH') || 'Црква', description: '', time: '15:00', subtitle: '' },
      { timeValue: '16:00', timePeriod: '', title: t('agenda.types.CEREMONY') || 'Церемонија', description: dc.venue || 'Градска сала', time: '16:00', subtitle: dc.venue || 'Градска сала' },
      { timeValue: '18:00', timePeriod: '', title: t('agenda.types.RECEPTION') || 'Прием', description: dc.venue || 'Голема сала', time: '18:00', subtitle: dc.venue || 'Голема сала' },
      { timeValue: '20:00', timePeriod: '', title: t('agenda.types.FIRST_DANCE') || 'Прв танц', description: '', time: '20:00', subtitle: '' },
    ],

    storyTitle: t('invitation.ourStory'),
    stories: dc.stories || [
      { imageUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&h=400&fit=crop', date: '2018', title: t('invitation.howWeMet'), text: t('invitation.howWeMetDefault') || 'Случајна средба во кафуле што го промени сè.', description: t('invitation.howWeMetDefault') || 'Случајна средба во кафуле што го промени сè.' },
      { imageUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=600&h=400&fit=crop', date: '2019', title: t('invitation.firstDate'), text: t('invitation.firstDateDefault') || 'Пикник на заход на сонцето покрај езерото, разговор што траеше со часови.', description: t('invitation.firstDateDefault') || 'Пикник на заход на сонцето покрај езерото, разговор што траеше со часови.' },
      { imageUrl: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=600&h=400&fit=crop', date: '2024', title: t('invitation.theProposal'), text: t('invitation.theProposalDefault') || 'Под ѕвездите, прашање беше поставено и ветување дадено.', description: t('invitation.theProposalDefault') || 'Под ѕвездите, прашање беше поставено и ветување дадено.' },
    ],

    storyPhotos: [
      { url: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=400&h=500&fit=crop', alt: 'Photo 1' },
      { url: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?w=400&h=500&fit=crop', alt: 'Photo 2' },
      { url: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=400&h=500&fit=crop', alt: 'Photo 3' },
      { url: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=400&h=500&fit=crop', alt: 'Photo 4' },
    ],
    storyImageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=2070&q=80',
    storyParagraphs: dc.storyParagraphs || [
      t('invitation.howWeMetDefault') || 'A chance encounter at a coffee shop that changed everything.',
      t('invitation.theProposalDefault') || 'Under the stars, a question was asked and a promise was made.',
    ],
    signatureUrl: '',
    rsvpMessage: '',
  });

  /* ---- Backend data ref ------------------------------------------ */
  const backendData = ref(null);
  // Story photos the event really has (not the design's demo photos).
  const serverStoryImageCount = ref(0);

  return {
    rootRef, entryRef, editsOnPhone,
    isGuestVisit, showEntry, showAgenda, showOurStory, entryType, entryDesign, musicTrack, signLook, scratchDate,
    heroFamily, detailsFamily, scheduleFamily, storyFamily,
    rootBg, palette, fonts, buttonStyle, cardStyle, spacingPreset, rsvpConfig,
    config, backendData, serverStoryImageCount,
  };
}
