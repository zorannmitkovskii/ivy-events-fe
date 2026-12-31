<template>
  <!-- TD-06 §9: the editor (its layout, bars, dialogs and sections) is
       InvitationEditor; this page draws the invitation inside it. -->
  <component :is="InvitationShell" ref="editLayoutRef" :inv="inv" :editor="editor" v-bind="shellProps">
  <div ref="rootRef" class="unified-invitation" :class="[preset.id, { 'edit-active': isEditMode }]" :style="rootStyle">
    <!-- A design's own demo names itself for screen readers and search
         engines ("Ohrid: digital wedding invitation"). Not on a real
         invitation: there the couple's names are the heading. -->
    <h1 v-if="demoHeading" class="sr-only" data-testid="design-demo-heading">{{ demoHeading }}</h1>
    <!-- INV-202: inside the catalogue's preview — says what is only an example -->
    <InvitationLanguageSwitch v-if="!isEditMode && !isEmbedPreview && !isGuestPreview && !isVideo" />
    <p v-if="isEmbedPreview && !route.query.approval" class="sample-preview-badge" data-testid="sample-preview-badge">
      {{ t('editSection.samplePreview.badge') }}
    </p>

    <!-- Loading overlay -->
    <div v-if="loading" class="loading-overlay">
      <div class="loading-spinner"></div>
    </div>

    <!-- A whole-page design (src/animated): it draws everything itself. -->
    <AnimatedInvitation
      v-if="isAnimated && !loading"
      ref="animatedRef"
      v-bind="animated"
      :reply-key="replyKey"
      :music="plays ? song : ''"
      @tap="startMusic"
      @enter="onEntered"
      @date-seen="onDateSeen"
      @edit="({ key }) => editLayoutRef?.requestSection(key, { height: 'half' })"
      @drawn="invitationDrawn = true"
    />
    <InvitationVideoEnd
      v-if="video && isAnimated && !loading"
      v-show="video.ended.value"
      :design="designId"
      :variant="animated.variant"
      :names="[animated.content.bride, animated.content.groom].filter(Boolean)"
      :address="video.address"
      @ready="endDrawn = true"
    />

    <div v-else-if="!isAnimated" v-show="!loading">

    <!-- ENTRY OVERLAY. Not before the event is there: it was drawn with the
         design's example names, then again under the guest's first tap. -->
    <InvitationEntry
      v-if="isSectionVisible('entry') && !loading"
      ref="entryRef"
      :type="entryType"
      :visible="showEntry"
      :lang="route.params.lang || 'mk'"
      :content="entryContent"
      :dear="entryDear"
      :colours="entryPaint"
      :photos="config.galleryPhotos"
      :tap-label="t('invitation.tapToOpen')"
      :is-edit-mode="isEditMode"
      :edit-label="t('editSection.entry')"
      @tap="startMusic"
      @fading="onUncovering"
      @enter="onEntered"
      @edit="editLayoutRef?.requestSection('entry')"
    />

    <!-- Hero. A section's "Edit" button (like any click in it) opens it
         through the editor layout's click on [data-edit-section]. -->
    <div v-show="!entryActive || entryOpening" data-edit-section="hero" :class="{ 'section--editing': isEditMode && activeRootSection === 'hero' }" style="position:relative;">
    <SectionEditButton :visible="isEditMode" :label="t('editSection.hero')" variant="dark" />
    <component
      v-if="heroComponent"
      :is="heroComponent"
      v-bind="heroProps"
    />
    </div>

    <!-- Decorations -->
    <template v-for="dec in preset.decorations" :key="dec">
      <DiamondDivider v-if="dec === 'diamond-divider'" v-show="!entryActive || entryOpening" />
      <OrnamentDivider v-if="dec === 'ornament-divider'" v-show="!entryActive || entryOpening" />
    </template>

    <!-- Event Details (dynamic component) -->
    <section v-show="!entryActive || entryOpening" v-if="isSectionVisible('details')" data-edit-section="details" :class="['section section--alt', { 'section--editing': isEditMode && activeRootSection === 'details' }]" data-reveal style="position:relative;">
      <SectionEditButton :visible="isEditMode" :label="t('editSection.details')" />
      <div class="section-inner">
        <component
          :is="detailsComponent"
          v-bind="detailsFamily === 'chateau' ? { weddingDetails: detailCards } : {}"
          :title="t('invitation.eventDetails')"
          :ceremony-label="t('invitation.ceremony')"
          :reception-label="t('invitation.reception')"
          :location-label="t('invitation.location')"
          :map-label="t('invitation.viewMap')"
          :ceremony-venue="shownDetails.ceremonyVenue"
          :ceremony-date="shownDetails.ceremonyDate"
          :ceremony-time="shownDetails.ceremonyTime"
          :ceremony-map-url="shownDetails.ceremonyMapUrl"
          :reception-venue="shownDetails.receptionVenue"
          :reception-date="shownDetails.receptionDate"
          :reception-time="shownDetails.receptionTime"
          :reception-map-url="shownDetails.receptionMapUrl"
          :venue="config.venue"
          :location-map-url="config.locationMapUrl"
          :countdown-date="config.weddingDateTime"
          :countdown-label="t('invitation.countdownLabel')"
          :card-bg="contrastCardBg"
          :card-border="cardStyle.cardBorder"
          :card-radius="cardStyle.cardRadius"
          :card-shadow="shadows.card"
          :accent-color="palette.accent"
          :secondary-color="palette.secondary"
          :text-color="palette.text"
          :divider-color="palette.secondary"
          :heading-font="fonts.heading"
          :body-font="fonts.body"
        />
      </div>
    </section>

    <!-- Schedule -->
    <!-- INV-402: an empty programme is left out for guests; the editor says it is empty. -->
    <section v-if="(isEditMode || (showAgenda && (isPrivate || isDesignDemo) && sectionHasContent.agendaList)) && isSectionVisible('agendaList')" v-show="!entryActive || entryOpening" data-edit-section="agendaList" :class="['section section--base', { 'section--editing': isEditMode && activeRootSection === 'agendaList' }]" data-reveal style="position:relative;">
      <SectionEditButton :visible="isEditMode" :label="t('editSection.agenda')" />
      <div class="section-inner">
        <p v-if="!sectionHasContent.agendaList" class="section-empty-hint" data-testid="preview-empty-hint">{{ t('editSection.sectionStates.previewEmpty') }}</p>
        <component
          v-else-if="scheduleComponent"
          :is="scheduleComponent"
          :title="t('invitation.schedule')"
          :events="config.scheduleEvents"
          :divider-color="palette.secondary"
          :heading-font="fonts.heading"
          :body-font="fonts.body"
        />
      </div>
    </section>

    <!-- Our Story -->
    <section v-if="(isEditMode || (showOurStory && sectionHasContent.ourStoryList)) && isSectionVisible('ourStoryList')" v-show="!entryActive || entryOpening" data-edit-section="ourStoryList" :class="['section section--alt', { 'section--editing': isEditMode && activeRootSection === 'ourStoryList' }]" data-reveal style="position:relative;">
      <SectionEditButton :visible="isEditMode" :label="t('editSection.ourStory')" />
      <div class="section-inner">
        <p v-if="!sectionHasContent.ourStoryList" class="section-empty-hint" data-testid="preview-empty-hint">{{ t('editSection.sectionStates.previewEmpty') }}</p>
        <component
          v-else-if="storyComponent"
          :is="storyComponent"
          :title="t('invitation.ourStory')"
          :stories="config.stories"
          :photos="config.storyPhotos || []"
          :image-url="config.storyImageUrl || ''"
          :signature-url="config.signatureUrl || ''"
          :paragraphs="config.storyParagraphs || []"
          :divider-color="palette.secondary"
          :heading-font="fonts.heading"
          :body-font="fonts.body"
        />
      </div>
    </section>

    <!-- RSVP -->
    <section v-show="!entryActive || entryOpening" v-if="isSectionVisible('rsvp')" id="rsvp-section" data-edit-section="rsvp" :class="['section section--base', { 'section--editing': isEditMode && activeRootSection === 'rsvp' }]" data-reveal style="position:relative;">
      <SectionEditButton :visible="isEditMode" :label="t('editSection.rsvp')" />
      <div class="section-inner">
        <div class="rsvp-header">
          <h2 class="section-title">{{ t('invitation.rsvp') }}</h2>
          <div class="section-divider"></div>
          <p class="rsvp-subtitle">{{ config.rsvpMessage }}</p>
        </div>

        <div class="rsvp-wrapper">
          <p v-if="isEmbedPreview" class="sample-preview-rsvp" data-testid="sample-preview-rsvp">
            {{ t('editSection.samplePreview.rsvpNote') }}
          </p>
          <!-- INV-602: the form as guests get it — a reply here is never sent -->
          <p v-else-if="isGuestPreview" class="sample-preview-rsvp" data-testid="guest-preview-rsvp">
            {{ t('editSection.guestPreview.rsvpNote') }}
          </p>
          <RsvpForm
            title=""
            :name-label="t('invitation.fullName')"
            :name-placeholder="t('invitation.namePlaceholder')"
            :add-guest-label="t('invitation.addGuest')"
            :child-label="t('invitation.child')"
            :attendance-label="t('invitation.willYouAttend')"
            :accept-label="t('invitation.joyfullyAccept')"
            :decline-label="t('invitation.regretfullyDecline')"
            :message-label="t('invitation.yourMessage')"
            :message-placeholder="t('invitation.messagePlaceholder')"
            :submit-label="t('invitation.sendRsvp')"
            :submitting-label="t('invitation.sending')"
            :accent-color="palette.accent"
            :accept-color="palette.accent"
            :decline-color="palette.secondary"
            :button-bg="buttonStyle.bg"
            :button-text="readableText(buttonStyle.bg, buttonStyle.text)"
            :heading-font="fonts.heading"
            :body-font="fonts.body"
            :border-radius="rsvpConfig.borderRadius"
            :max-guests="rsvpConfig.maxGuests"
            :contact-method="rsvpConfig.contactMethod"
            :event-inactive="rsvpState.closed"
            :notice="rsvpState.text"
            :invited-people="invitedPeople"
            :custom-questions="rsvpConfig.customQuestions"
            :asks-meals="rsvpConfig.asksMeals !== false"
            :previous-answers="previousAnswers"
            :send="isEmbedPreview || isGuestPreview ? sendSampleRsvp : onRsvpSubmit"
            :reply-key="replyKey"
          />
        </div>
      </div>
    </section>

    <MadeByIvy v-show="!entryActive || entryOpening" />
    <MusicCredit v-if="plays" v-show="!entryActive || entryOpening" :track-id="song" />
    </div>

    <InvitationMusic v-if="plays && !loading" ref="musicRef" :track="song" :covered="entryActive" />
  </div>
  </component>
</template>

<script setup>
import { computed, defineAsyncComponent, ref, watch, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { DESIGN_PRESETS } from '@/config/designPresets/index.js';
import { useWeddingInvitation } from '@/composables/useWeddingInvitation';
import { useInvitationEditor } from '@/composables/invitation/useInvitationEditor';
import { HERO_COMPONENTS, DETAILS_COMPONENTS, SCHEDULE_COMPONENTS, STORY_COMPONENTS } from '@/components/invitations/wedding/heroes/index.js';
import { formatWeddingDateFull } from '@/utils/date.js';
import { readableText } from '@/utils/contrast.js';
import { eventOver, repliesLate, rsvpNotice } from '@/utils/rsvpNotice';
import { useAnimatedInvitation } from '@/composables/invitation/useAnimatedInvitation';

// Shared component imports
import { loadedInvitationEditor, loadInvitationEditor } from '@/components/invitations/editor/loadEditor';
import InvitationViewLayout from '@/components/invitations/shared/InvitationViewLayout.vue';
import InvitationEntry from '@/components/invitations/entries/InvitationEntry.vue';
import RsvpForm from '@/components/invitations/shared/RsvpForm.vue';
import InvitationMusic from '@/components/invitations/shared/InvitationMusic.vue';
import { useInvitationVideo } from '@/composables/invitation/useInvitationVideo';
import { isVideoVisit } from '@/utils/videoVisit';
import { ANIMATED_DESIGNS } from '@/animated';
import { preloadIntroPage } from '@/animated/pages.js';
import { demoTrack } from '@/config/musicTracks.js';
import MadeByIvy from '@/components/invitations/shared/MadeByIvy.vue';
import MusicCredit from '@/components/invitations/shared/MusicCredit.vue';
import InvitationLanguageSwitch from '@/components/invitations/shared/InvitationLanguageSwitch.vue';
import { mayTakeDesign } from '@/utils/takeDesign';
import { DEFAULT_ENTRY, ENTRY_INTROS, entryColours } from '@/config/entryCatalog.js';
import { buildContent, greetingFor } from '@/animated/content.js';
import { rememberDateSeen } from '@/utils/dateSeen';
import { rememberEntrySeen } from '@/utils/entrySeen';
import AnimatedInvitation from '@/components/invitations/animated/AnimatedInvitation.vue';
import DiamondDivider from '@/components/invitations/wedding/decorations/DiamondDivider.vue';
import OrnamentDivider from '@/components/invitations/wedding/decorations/OrnamentDivider.vue';
import SectionEditButton from '@/components/invitations/shared/SectionEditButton.vue';
import { useI18n } from 'vue-i18n';
import { designSeoCopy, designSeoText } from '@/utils/designSeo';
import { isInvitationEditor } from '@/utils/invitationPageKey';

const route = useRoute();
// The editor is downloaded only where it is used: a page is either the editor
// or an invitation being looked at for as long as it is open.
const InvitationShell = isInvitationEditor(route)
  ? loadedInvitationEditor() || defineAsyncComponent(loadInvitationEditor)
  : InvitationViewLayout;
const InvitationVideoEnd = defineAsyncComponent(() => import('@/components/invitations/video/InvitationVideoEnd.vue'));
const designId = computed(() => route.params.design || route.query.design || 'coastal-breeze');
const isBuilder = computed(() => designId.value === 'my-wedding');
const preset = computed(() => {
  if (isBuilder.value) return DESIGN_PRESETS['coastal-breeze'];
  return DESIGN_PRESETS[designId.value] || DESIGN_PRESETS['coastal-breeze'];
});

// A guest waits for the closed invitation. A design with a single opening needs
// no answer from the server to know which one: both are asked for at once.
if (route.query.eventId && route.query.edit !== 'true') {
  const own = ENTRY_INTROS[preset.value.entryType || DEFAULT_ENTRY];
  const intros = ANIMATED_DESIGNS[designId.value]?.intros || (own ? [own] : []);
  if (intros.length === 1) preloadIntroPage(intros[0], route.params.lang || 'mk');
}

// Destructure everything from the master composable
const inv = useWeddingInvitation(preset.value);
// Re-export for template usage
const {
  rootRef, entryRef, loading, config, palette, fonts, buttonStyle, cardStyle, rsvpConfig,
  eventId, eventLoad, isGuestVisit, showEntry, entryActive, showAgenda, showOurStory, entryType, musicTrack, rootBg,
  heroFamily, detailsFamily, scheduleFamily, storyFamily,
  isEditMode, activeRootSection, isDraftPreview,
  isSectionVisible, sectionHasContent, isPrivate, isDesignDemo, detailCards, shownDetails, backendData,
  rootStyle, shadows, contrastCardBg,
  onRsvpSubmit, invitedPeople, previousAnswers, linkState, t,
} = inv;

// The wedding day in the language the invitation is open in, with the
// weekday, on the envelope and the hero (TD-07 §11.1). Drawn from the date
// itself, so switching MK / SQ / EN redraws it without touching what is saved.
const shownWeddingDate = computed(() => {
  const iso = config.weddingDateTime;
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return config.weddingDate || '';
  return formatWeddingDateFull(d, route.params.lang || 'mk');
});

/** Whose reply is being typed here; '' where none is sent. */
const replyKey = isGuestVisit() ? `${eventId}|${route.query.g || ''}` : '';

/*
 * Drawn inside the design catalogue's preview (INV-202): the page as a guest
 * sees it, without the flow's own bars, and an RSVP that is never sent — the
 * same page may be showing a real event's content (dashboard).
 */
const isEmbedPreview = computed(() => route.query.embed === '1' && route.query.preview === '1' && !isEditMode.value);

// The page's heading on a design's demo: the same words as its title tag.
const { te } = useI18n();
const demoHeading = computed(() => {
  if (!isDesignDemo.value || route.query.embed === '1') return '';
  const copy = designSeoCopy(route);
  return copy ? designSeoText(copy, 'title', { t, te }) : '';
});
async function sendSampleRsvp() { /* a preview: nothing is sent */ }

// FD-06a §3: "Edit this invitation" on a design's own demo, for a visitor who
// is not signed in. Never on a real invitation (it has an event), in the
// catalogue's small preview, or for the builder (no longer started, TD-07 §5).
const showDemoEdit = computed(() =>
  isDesignDemo.value && route.query.embed !== '1' && !isBuilder.value
    && !!DESIGN_PRESETS[designId.value] && mayTakeDesign());
// Its bar (back to the designs, "Edit this invitation") is the page's frame.
const shellProps = computed(() =>
  (InvitationShell === InvitationViewLayout ? { demo: showDemoEdit.value, covered: entryActive.value } : {}));

/* ---- The final preview as a guest (INV-602) ------------------------ */
// The editor's own "preview as guest" (INV-104, ?preview=1): this page, its
// state and the renderer guests get — without the editor — in a phone or
// computer view, with notes on what guests will not see. Going back to
// editing keeps the page and its draft: it is the same route record.
const isGuestPreview = computed(() => isDraftPreview.value && !isEmbedPreview.value);

// Event not active → disable RSVP submit
const eventNotActive = computed(() => {
  // rsvpOpen: the server's own check for a guest's reply (an invitation was
  // bought). Absent from older servers — then only the status decides.
  if (backendData.value?.event?.rsvpOpen === false) return true;
  const s = backendData.value?.event?.status;
  return s && s !== 'ACTIVE';
});

// What the guest is told about replying; the editor and its previews keep only the closed state.
const rsvpState = computed(() => {
  const { timezone, date, endDate } = backendData.value?.event || {};
  const guest = !!backendData.value?.event && !isEditMode.value && !isEmbedPreview.value && !isGuestPreview.value;
  const notice = rsvpNotice({
    inactive: !!eventNotActive.value,
    over: guest && eventOver(date, timezone) && !(endDate && !eventOver(endDate, timezone)),
    late: guest && repliesLate(rsvpConfig.deadline, timezone),
    link: guest ? linkState.value : '',
  });
  return { closed: !!notice?.closed, text: notice ? t(notice.key) : '' };
});

// The editor's state and handlers (useInvitationEditor), drawn by
// InvitationEditor. Created here, so its watchers and hooks keep their place
// in this page's setup. `editLayoutRef` is the editor component (INV-103).
const editor = useInvitationEditor({
  inv, preset, designId, isBuilder, isEmbedPreview, isGuestPreview, eventNotActive,
});
const { editLayoutRef } = editor;

// The animated designs (src/animated): what their page is drawn from.
const isVideo = isVideoVisit(route);
const { isAnimated, animated } = useAnimatedInvitation({
  inv, designId, isGuestPreview, rsvpState, isVideo,
  send: (payload) => (isEmbedPreview.value || isGuestPreview.value ? sendSampleRsvp() : onRsvpSubmit(payload, { stay: true })),
});

// Being filmed (TD-20): plays by itself and ends with a card of its own.
const animatedRef = ref(null);
const video = isVideo ? useInvitationVideo({
  stage: () => animatedRef.value,
  staysUp: () => !!animated.value.scratch,
}) : null;
const invitationDrawn = ref(false);
const endDrawn = ref(false);
// Never with the design's example names: those are on screen when the event could not be read.
watch(() => invitationDrawn.value && endDrawn.value && eventLoad.value === 'loaded' && !!backendData.value?.event,
  (ready) => { if (ready) video?.onReady(); });

// The opening of the designs built from components (config/entryCatalog.js).
const entryContent = computed(() => buildContent({
  config, details: [], agenda: [], lang: route.params.lang || 'mk', t,
}));
const entryDear = computed(() => greetingFor(invitedPeople.value, route.params.lang || 'mk'));
const entryPaint = computed(() => entryColours({ rootBg: rootBg.value, palette, cardStyle }, entryType.value));
// The opening began to uncover the invitation: it is drawn from here on.
const entryOpening = ref(false);
watch(showEntry, () => { entryOpening.value = false; });

// Remembered as soon as the invitation shows, not when the fade ends: a guest
// who reloads in between has seen it too.
function onUncovering() {
  entryOpening.value = true;
  if (isGuestVisit()) rememberEntrySeen(eventId);
}

// The song plays for guests and in "preview as guest", never while editing or
// in the catalogue's small preview.
// The video gets its song from the renderer.
const plays = computed(() => !isEditMode.value && !isEmbedPreview.value && !isVideo);
// A design's demo has a song of its own. Never put in musicTrack: that one is
// the couple's choice and is saved with their invitation.
const song = computed(() => {
  if (!isDesignDemo.value) return musicTrack.value;
  return route.query.embed === '1' ? '' : demoTrack(ANIMATED_DESIGNS[designId.value]?.category);
});
const musicRef = ref(null);
function startMusic() { musicRef.value?.start(); }

function onDateSeen() {
  if (isGuestVisit()) rememberDateSeen(eventId);
}

function onEntered() {
  showEntry.value = false;
  if (isGuestVisit()) rememberEntrySeen(eventId);
}

// Lock scroll while entry overlay is active
watch(entryActive, (active) => {
  if (active) {
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  } else {
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
  }
}, { immediate: true });
// Left with the overlay still closed (Back to the designs): the lock is this
// page's, and the next one could not be scrolled with it.
onBeforeUnmount(() => {
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
});

// Dynamic section components - reactive to user selection
const heroComponent = computed(() => HERO_COMPONENTS[heroFamily.value] || null);
const detailsComponent = computed(() => DETAILS_COMPONENTS[detailsFamily.value] || DETAILS_COMPONENTS.coastal);
const scheduleComponent = computed(() => SCHEDULE_COMPONENTS[scheduleFamily.value] || null);
const storyComponent = computed(() => STORY_COMPONENTS[storyFamily.value] || null);

// Unified hero props — each hero component takes only what it declares
const heroProps = computed(() => ({
  brideName: config.brideName,
  groomName: config.groomName,
  weddingDate: shownWeddingDate.value,
  weddingDateTime: config.weddingDateTime,
  time: config.weddingTime,
  venue: config.venue,
  location: config.location,
  mapUrl: config.heroMapUrl,
  mapLabel: t('invitation.viewMap'),
  photoUrl: config.heroPhotoUrl,
  labelText: config.heroLabel,
  subtitle: config.heroLabel,
  inviteText: config.heroLabel,
  ctaLabel: config.ctaLabel,
  accentColor: palette.accent,
  accentHover: palette.accent,
  dividerColor: palette.secondary,
  headingFont: fonts.heading,
  bodyFont: fonts.body,
  gradientStart: rootBg.value,
  gradientMid: cardStyle.sectionBg || rootBg.value,
  gradientEnd: rootBg.value,
  collagePhotos: config.galleryPhotos,
}));
</script>

<style scoped>
/* INV-202: the catalogue's preview — sample content is labelled as such */
.sample-preview-badge {
  position: fixed;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3000;
  max-width: calc(100% - 24px);
  margin: 0;
  padding: 6px 12px;
  border-radius: 999px;
  background: #fef0c7;
  color: #93370d;
  font-family: system-ui, sans-serif;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
  box-shadow: 0 2px 8px rgba(16, 24, 40, 0.15);
  pointer-events: none;
}

.sample-preview-rsvp {
  margin: 0 0 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: #fef0c7;
  color: #93370d;
  font-size: 13px;
  text-align: center;
}

.unified-invitation {
  container-type: inline-size;
  /* INV-602: a long name, title or word wraps inside its card instead of
     pushing the invitation wider than a phone (checked in the guest preview). */
  overflow-wrap: anywhere;
  font-family: var(--font-body);
  background: var(--root-bg, #fff);
  color: var(--theme-text, var(--ink-2));
  min-height: 100vh;
  -webkit-font-smoothing: antialiased;
}

.section { padding: var(--section-padding, 80px 24px); }
.section-inner { max-width: 1200px; margin: 0 auto; padding: 0 16px; }
.section--base { background: var(--root-bg, #fff); }
.section--alt { background: var(--section-bg, var(--sunken)); }
.section--editing { outline: 2px dashed var(--theme-accent, #60a5fa); outline-offset: -2px; }

.section-header { text-align: center; margin-bottom: var(--content-gap, 32px); }
.section-title { font-family: var(--font-heading); font-size: 36px; font-weight: 400; color: var(--theme-text, var(--ink)); margin: 0 0 12px; }
.section-divider { width: 64px; height: 1px; background: var(--theme-secondary, #fda4af); margin: 0 auto; }

.details-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--content-gap, 24px); margin-bottom: var(--content-gap, 32px); }
.card-svg { width: 100%; height: 100%; }
.map-link { display: flex; align-items: center; gap: 4px; font-family: var(--font-body); font-size: 13px; font-weight: 500; color: var(--theme-accent, #60a5fa); text-decoration: none; transition: opacity 0.2s; }
.map-link:hover { opacity: 0.8; }
.bold { font-weight: 600; }

.countdown-bar { margin-top: var(--content-gap, 32px); padding: 24px; background: var(--card-bg, #fff); border-radius: var(--card-radius, 24px); box-shadow: var(--card-shadow, 0px 4px 20px rgba(0,0,0,0.08)); }

.rsvp-header { text-align: center; margin-bottom: var(--content-gap, 32px); }
.rsvp-subtitle { font-family: var(--font-body); font-size: 15px; color: var(--theme-text, var(--ink-3)); opacity: 0.7; margin-top: 12px; }
.rsvp-wrapper { max-width: 640px; margin: 0 auto; background: var(--card-bg, #fff); padding: var(--card-padding, 32px); border-radius: var(--card-radius, 24px); box-shadow: var(--card-shadow, 0px 4px 20px rgba(0,0,0,0.08)); }

.loading-overlay { display: flex; align-items: center; justify-content: center; min-height: 100vh; }
.loading-spinner { width: 36px; height: 36px; border: 3px solid var(--line); border-top-color: var(--theme-accent, #60a5fa); border-radius: 50%; animation: spin 0.8s linear infinite; }

/* Scroll reveal — disabled in edit mode so sections stay visible */
.unified-invitation:not(.edit-active) [data-reveal] { opacity: 0; transform: translateY(24px); transition: opacity 0.6s ease, transform 0.6s ease; }
.unified-invitation:not(.edit-active) [data-reveal].revealed { opacity: 1; transform: translateY(0); }
.unified-invitation.edit-active [data-reveal] { opacity: 1; transform: none; }


/* INV-402: an empty section in the editor preview — guests never see it. */
.section-empty-hint {
  margin: 0 auto;
  max-width: 420px;
  padding: 16px;
  border: 1px dashed currentColor;
  border-radius: 10px;
  text-align: center;
  font-size: 14px;
  font-style: italic;
  opacity: 0.8;
}

/* A phone: 16px on each side of the reply form, not two edges one in another. */
@container (max-width: 480px) {
  #rsvp-section { padding-left: 16px; padding-right: 16px; }
  #rsvp-section .section-inner { padding: 0; }
  .rsvp-wrapper { padding: 20px 16px; }
}

@container (min-width: 1024px) { .section-title { font-size: 48px; } }
</style>

<!-- Unscoped: auto-contrast text colors per background zone -->
<style>
/* ---- Root-level text (on --root-bg) ---- */
.unified-invitation {
  color: var(--theme-text, var(--ink));
}

/* ---- Section-level text (on --section-bg) ---- */
.unified-invitation .section--alt .section-title,
.unified-invitation .section--alt .section-header,
.unified-invitation .section--alt .schedule-title,
.unified-invitation .section--alt .gallery-title,
.unified-invitation .section--alt .story-title,
.unified-invitation .section--alt .timeline-title,
.unified-invitation .section--alt .timeline-heading,
.unified-invitation .section--alt .story-paragraph {
  color: var(--section-text, var(--ink));
}

/* ---- Base section text (on --root-bg) ---- */
.unified-invitation .section--base .section-title,
.unified-invitation .section--base .section-header,
.unified-invitation .section--base .schedule-title,
.unified-invitation .section--base .agenda-title,
.unified-invitation .section--base .timeline-title,
.unified-invitation .section--base .timeline-heading {
  color: var(--theme-text, var(--ink));
}

/* ---- Schedule/Agenda items (on section bg) ---- */
.unified-invitation .section--base .schedule-item .item-title,
.unified-invitation .section--base .schedule-item .time-value,
.unified-invitation .section--base .agenda-item .item-title,
.unified-invitation .section--base .event-title,
.unified-invitation .section--base .time-badge,
.unified-invitation .section--base .time-pill {
  color: var(--theme-text, var(--ink));
}
.unified-invitation .section--base .schedule-item .item-description,
.unified-invitation .section--base .schedule-item .time-period,
.unified-invitation .section--base .agenda-item .item-description,
.unified-invitation .section--base .agenda-item .item-venue,
.unified-invitation .section--base .event-subtitle {
  color: var(--theme-text-muted, var(--ink-3));
}

.unified-invitation .section--alt .schedule-item .item-title,
.unified-invitation .section--alt .schedule-item .time-value,
.unified-invitation .section--alt .agenda-item .item-title,
.unified-invitation .section--alt .event-title,
.unified-invitation .section--alt .time-badge,
.unified-invitation .section--alt .time-pill {
  color: var(--section-text, var(--ink));
}
.unified-invitation .section--alt .schedule-item .item-description,
.unified-invitation .section--alt .schedule-item .time-period,
.unified-invitation .section--alt .agenda-item .item-description,
.unified-invitation .section--alt .agenda-item .item-venue,
.unified-invitation .section--alt .event-subtitle {
  color: var(--section-text-muted, var(--ink-3));
}

/* ---- Our Story items ---- */
.unified-invitation .section--alt .story-card .card-title,
.unified-invitation .section--alt .card-heading {
  color: var(--section-text, var(--ink));
}
.unified-invitation .section--alt .story-card .card-description,
.unified-invitation .section--alt .story-card .card-date,
.unified-invitation .section--alt .card-text {
  color: var(--section-text-muted, var(--ink-3));
}

/* ---- Card-level text (on --card-bg) ---- */
.unified-invitation .detail-card .detail-title {
  color: var(--card-text, var(--ink));
}
.unified-invitation .detail-card .detail-body,
.unified-invitation .detail-card .detail-body p,
.unified-invitation .detail-card .detail-footer {
  color: var(--card-text-muted, var(--ink-3));
}
.unified-invitation .countdown-bar {
  color: var(--card-text, var(--ink));
}

/* ---- RSVP text ---- */
.unified-invitation .rsvp-header .section-title,
.unified-invitation .rsvp-form .rsvp-title {
  color: var(--theme-text, var(--ink)) !important;
}
.unified-invitation .rsvp-subtitle {
  color: var(--theme-text-muted, var(--ink-3)) !important;
}
.unified-invitation .rsvp-form label,
.unified-invitation .rsvp-form .field-label,
.unified-invitation .rsvp-form .guest-name,
.unified-invitation .rsvp-form .section-label {
  color: var(--theme-text, var(--ink)) !important;
}
.unified-invitation .rsvp-form input,
.unified-invitation .rsvp-form textarea,
.unified-invitation .rsvp-form select {
  background: var(--item-bg, var(--sunken)) !important;
  color: var(--theme-text, var(--ink)) !important;
  border-color: var(--theme-text-muted, var(--line-2)) !important;
}
.unified-invitation .rsvp-wrapper {
  background: var(--card-bg, #fff);
}

/* ---- Force all text inside schedule/agenda to use theme colors ---- */
.unified-invitation .section--base .schedule-title,
.unified-invitation .section--base .item-title,
.unified-invitation .section--base .time-value,
.unified-invitation .section--base .agenda-title {
  color: var(--theme-text, var(--ink)) !important;
}
.unified-invitation .section--base .item-description,
.unified-invitation .section--base .time-period {
  color: var(--theme-text-muted, var(--ink-3)) !important;
}
.unified-invitation .section--alt .schedule-title,
.unified-invitation .section--alt .gallery-title,
.unified-invitation .section--alt .item-title,
.unified-invitation .section--alt .time-value {
  color: var(--section-text, var(--ink)) !important;
}
.unified-invitation .section--alt .item-description,
.unified-invitation .section--alt .time-period {
  color: var(--section-text-muted, var(--ink-3)) !important;
}

/* ---- Detail card internal text ---- */
.unified-invitation .detail-card .card-title {
  color: var(--card-text, var(--ink)) !important;
}
.unified-invitation .detail-card p,
.unified-invitation .detail-card .map-link {
  color: var(--card-text-muted, var(--ink-3)) !important;
}
.unified-invitation .detail-card .bold {
  color: var(--card-text, var(--ink)) !important;
}

/* ---- Countdown text ---- */
.unified-invitation .countdown-bar .countdown-value,
.unified-invitation .countdown-bar .countdown-label,
.unified-invitation .countdown-bar .timer-number,
.unified-invitation .countdown-bar .timer-label {
  color: var(--card-text, var(--ink)) !important;
}

/* ---- Hero text ---- */
.unified-invitation .hero-subtitle,
.unified-invitation .hero-date,
.unified-invitation .hero-venue,
.unified-invitation .hero-location,
.unified-invitation .hero-label {
  color: var(--theme-text-muted, var(--ink-3));
}
.unified-invitation .hero-title,
.unified-invitation .hero-names,
.unified-invitation .hero-couple {
  color: var(--theme-text, var(--ink));
}

/* ---- Time badge/pill backgrounds + text (contrast with badge bg, not section bg) ---- */
.unified-invitation .section--base .time-badge {
  background: var(--badge-bg, #f6f1e3);
  color: var(--badge-text, var(--ink));
}
.unified-invitation .section--alt .time-badge {
  background: var(--badge-bg-alt, #f6f1e3);
  color: var(--badge-text-alt, var(--ink));
}
.unified-invitation .section--base .time-pill {
  background: var(--badge-bg, #f6f1e3) !important;
  color: var(--badge-text, var(--ink));
}
.unified-invitation .section--alt .time-pill {
  background: var(--badge-bg-alt, #f6f1e3) !important;
  color: var(--badge-text-alt, var(--ink));
}
.unified-invitation .section--base .timeline-dot {
  background: var(--badge-bg, #E6E6FA) !important;
}
.unified-invitation .section--alt .timeline-dot {
  background: var(--badge-bg-alt, #E6E6FA) !important;
}

/* ---- Our Story / Agenda card backgrounds (same hue, slightly lighter) ---- */
.unified-invitation .section--alt .story-card {
  background: var(--item-bg-alt, #fff) !important;
}
.unified-invitation .section--base .story-card {
  background: var(--item-bg, #fff) !important;
}
.unified-invitation .section--alt .event-card {
  background: var(--item-bg-alt, #fff) !important;
}
.unified-invitation .section--base .event-card {
  background: var(--item-bg, #fff) !important;
}
</style>
