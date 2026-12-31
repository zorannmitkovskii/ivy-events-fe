import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { ANIMATED_DESIGNS, ANIMATED_GALLERY_MAX, introFor, isAnimatedDesign, takesScratch, takesSign, variantOfLook } from '@/animated';
import { buildContent, greetingFor, hiddenParts, onlyEntered } from '@/animated/content.js';
import { withoutUnsavedExamples } from '@/utils/creationSteps';
import { dateSeen } from '@/utils/dateSeen';
import { askedQuestions } from '@/utils/guestQuestions';
import { demoAgeOf } from '@/animated/demoAges.js';
import { COMPANY_DEMOS, SCHOOL_DEMOS, isAdultBirthday } from '@/animated/presets.js';

/**
 * A video has a few seconds after the opening: the names, the day, the place
 * and the programme. The countdown would be wrong the next day (TD-20).
 */
const NOT_IN_VIDEO = ['count', 'story', 'speakers', 'gallery', 'info', 'rsvp'];

/**
 * What an animated design's page is drawn from: the open invitation's state as
 * the props of AnimatedInvitation.vue.
 *
 * Guests see only the event's own content. The design's examples (photos,
 * story, programme) show where the other designs show them too: on the design's
 * own demo and in the editor, never in place of something the couple left out.
 *
 * @param {object} p
 * @param {object} p.inv            useWeddingInvitation's object
 * @param {import('vue').Ref} p.designId        the route's design
 * @param {import('vue').Ref} p.isGuestPreview  the editor's "preview as guest"
 * @param {import('vue').Ref} p.rsvpState  { closed, text }: whether replies are taken and what the guest is told
 * @param {boolean} [p.isVideo]     being filmed: nobody can reply in a video
 * @param {Function} p.send         sends a reply; resolves once it is stored
 */
export function useAnimatedInvitation({ inv, designId, isGuestPreview, rsvpState, isVideo = false, send }) {
  const route = useRoute();
  const {
    config, rootBg, palette, rsvpConfig, showEntry, entryType, entryDesign, signLook, scratchDate,
    showAgenda, showOurStory, isEditMode, isPrivate, isDesignDemo, isSectionVisible, sectionHasContent,
    eventDetails, photos, backendData, invitedPeople, previousAnswers, t, eventId, isGuestVisit,
  } = inv;

  // Asked once: a date scratched off now stays as it is, it is not drawn again.
  const seen = isGuestVisit() && dateSeen(eventId);

  const isAnimated = computed(() => isAnimatedDesign(designId.value));
  const lang = computed(() => route.params.lang || 'mk');
  const showsExamples = computed(() => isEditMode.value || isDesignDemo.value);

  const details = computed(() => {
    if (!isSectionVisible('details')) return [];
    const items = eventDetails.items.value;
    if (items.length) return showsExamples.value ? items : withoutUnsavedExamples(items, 'eventDetails');
    return backendData.value?.weddingDetails || [];
  });

  // As the other designs: the programme is on the private link only (TD-06 О5).
  const agenda = computed(() =>
    ((isEditMode.value || (showAgenda.value && (isPrivate.value || isDesignDemo.value))) && isSectionVisible('agendaList')
      ? config.scheduleEvents || [] : []));

  const stories = computed(() =>
    ((isEditMode.value || (showOurStory.value && sectionHasContent.value.ourStoryList)) && isSectionVisible('ourStoryList')
      ? config.stories || [] : []));

  const heroPhoto = computed(() => {
    if (showsExamples.value) return config.heroPhotoUrl || null;
    const own = photos.slot('hero', 0);
    return (own.own && own.url) || backendData.value?.event?.heroImageUrl || null;
  });

  const gallery = computed(() => {
    const own = [];
    for (let i = 0; i < ANIMATED_GALLERY_MAX; i++) {
      const slot = photos.slot('collage', i);
      if (slot.own && slot.url) own.push(slot.url);
    }
    if (own.length || !showsExamples.value) return own;
    return (config.galleryPhotos || []).slice(0, ANIMATED_GALLERY_MAX).map((p) => p.url).filter(Boolean);
  });

  // The example company (or a child's age) only on the design's own demo: in the editor it would
  // look like part of the invitation, and it is never saved.
  const shownConfig = computed(() => {
    const category = isDesignDemo.value && ANIMATED_DESIGNS[designId.value]?.category;
    if (category === 'PROM') return { ...config, schoolInfo: SCHOOL_DEMOS[lang.value] || SCHOOL_DEMOS.mk };
    if (category === 'CORPORATE') return { ...config, companyInfo: COMPANY_DEMOS[lang.value] || COMPANY_DEMOS.mk };
    if (category === 'BIRTHDAY') return { ...config, celebratedAge: demoAgeOf(designId.value, isAdultBirthday(designId.value)) };
    return showsExamples.value || isGuestPreview.value ? config : onlyEntered(config, backendData.value || {});
  });

  const content = computed(() => buildContent({
    config: shownConfig.value,
    details: details.value,
    agenda: agenda.value,
    stories: stories.value,
    rsvpDeadline: rsvpConfig.deadline || backendData.value?.event?.rsvpDeadline || '',
    lang: lang.value,
    t,
  }));

  const animated = computed(() => (isAnimated.value ? {
    design: designId.value,
    variant: variantOfLook(designId.value, { rootBg: rootBg.value, palette }),
    intro: isSectionVisible('entry') ? introFor(designId.value, entryType.value, entryDesign.value) : '',
    introVisible: showEntry.value,
    // Chosen with another design: kept, shown only where it has a place.
    sign: takesSign(designId.value) ? signLook.value : '',
    scratch: scratchDate.value && !seen && takesScratch(designId.value) && !!content.value.dateText,
    lang: lang.value,
    content: content.value,
    dear: greetingFor(invitedPeople.value, lang.value, {
      formal: ANIMATED_DESIGNS[designId.value].category === 'CORPORATE',
      friends: ANIMATED_DESIGNS[designId.value].category === 'BIRTHDAY' && (isAdultBirthday(designId.value) ? 'adults' : true),
    }),
    hide: isVideo ? NOT_IN_VIDEO : hiddenParts(content.value, { photos: gallery.value, rsvp: isSectionVisible('rsvp') }),
    video: isVideo,
    photo: heroPhoto.value,
    photos: gallery.value,
    isEditMode: isEditMode.value,
    title: [config.brideName, config.groomName].filter(Boolean).join(' & '),
    invitedPeople: invitedPeople.value,
    maxGuests: Number(rsvpConfig.maxGuests) || 5,
    questions: askedQuestions(rsvpConfig.customQuestions),
    asksMeals: rsvpConfig.asksMeals !== false,
    previousAnswers: previousAnswers?.value || [],
    // Nothing is sent from a preview, so its form stays open to be tried.
    rsvpClosed: rsvpState.value.closed && !isGuestPreview.value,
    rsvpNotice: isGuestPreview.value ? '' : rsvpState.value.text,
    send,
  } : {}));

  return { isAnimated, animated };
}
