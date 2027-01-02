<template>
  <!-- The page scrolls inside its own frame: `fixed` is the screen for a guest,
       and the device frame in the editor and the previews (it is transformed). -->
  <div class="animated" data-testid="animated-invitation" :data-design="design" :data-variant="variant">
    <div ref="pageHost" class="animated__layer" />
    <div v-show="introShown" ref="introHost" class="animated__layer" data-testid="animated-intro" />
    <div v-if="isEditMode && introShown" class="animated__edit-intro">
      <SectionEditButton :visible="true" :label="t('editSection.entry')" variant="dark" @click="emit('edit', { key: 'entry' })" />
    </div>
    <p v-if="failed" class="animated__failed" role="alert">
      {{ t('animated.failed') }}
      <button type="button" @click="tryAgain">{{ t('animated.retry') }}</button>
      <a v-if="isExample" :href="`/${lang}/designs`">{{ t('animated.toDesigns') }}</a>
    </p>
  </div>
</template>

<script setup>
/*
 * An animated invitation (src/animated): the design's page in an iframe of this
 * origin, and over it the intro's page, which is see-through and uncovers it.
 *
 * One tap: the intro plays by itself to the end. It says when the invitation
 * under it starts to show ("open": its cover begins its entrance) and when
 * nothing of the intro is left ("finish": it is taken away).
 *
 * The pages read their content from `frameElement.__ivy`, set before the page
 * is loaded, and talk back with messages. In the editor a change draws the page
 * again behind the one on screen and swaps them, at the same scroll place.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import SectionEditButton from '@/components/invitations/shared/SectionEditButton.vue';
import { loadDesignPage, loadIntroPage } from '@/animated/pages.js';
import { introColours } from '@/animated';
import { withoutDate } from '@/animated/content.js';
import { coverStrip, footStrip } from '@/animated/foot.js';
import { trackById } from '@/config/musicTracks.js';
import { IVY_SITE } from '@/config/ivySite.js';
import { onFrameTap, passKeysOn } from '@/utils/frameTap';
import { carriedReply, typedReply } from '@/utils/replyDraft';

const props = defineProps({
  design: { type: String, required: true },
  /** The colouring, 1–4. */
  variant: { type: Number, default: 1 },
  /** The intro's id; '' = the invitation opens by itself. */
  intro: { type: String, default: '' },
  introVisible: { type: Boolean, default: false },
  /** The couple's sign (config/signLooks.js); '' = the design's own initials. */
  sign: { type: String, default: '' },
  /** The date is covered until the guest scratches it off (runtime/grebi.js). */
  scratch: { type: Boolean, default: false },
  lang: { type: String, default: 'mk' },
  /** animated/content.js: the page's data, greeting, and the parts left out. */
  content: { type: Object, required: true },
  dear: { type: String, default: '' },
  hide: { type: Array, default: () => [] },
  photo: { type: String, default: null },
  photos: { type: Array, default: () => [] },
  isEditMode: { type: Boolean, default: false },
  /** The invitation's own title, for a screen reader. */
  title: { type: String, default: '' },
  invitedPeople: { type: Array, default: () => [] },
  maxGuests: { type: Number, default: 5 },
  /** The couple's own questions (utils/guestQuestions), and what this guest answered before. */
  questions: { type: Array, default: () => [] },
  /** Whether the form asks for meals and allergies: the event's package decides. */
  asksMeals: { type: Boolean, default: true },
  previousAnswers: { type: Array, default: () => [] },
  rsvpClosed: { type: Boolean, default: false },
  rsvpNotice: { type: String, default: '' },
  /** Sends a reply; resolves once it is stored (as RsvpForm's). */
  send: { type: Function, required: true },
  /** The guest's own invitation: what they typed survives a change of language. */
  replyKey: { type: String, default: '' },
  /** The song's id (config/musicTracks.js): its author is named at the bottom. */
  music: { type: String, default: '' },
  /** Filmed (TD-20): closed until begin(), however long the drawing takes. */
  video: { type: Boolean, default: false },
  /** A "Save the Date" (TD-19): `{ text, button, press }` under the cover; no button when it is ''. */
  note: { type: Object, default: null },
});
const emit = defineEmits(['tap', 'enter', 'edit', 'date-seen', 'drawn']);
const route = useRoute();
const { t } = useI18n();

// An intro that does not come up in this time never blocks the invitation.
const INTRO_READY_MS = 8000;
// The renderer's computer is slow and nobody waits in front of it.
const VIDEO_INTRO_READY_MS = 60000;
const REDRAW_MS = 350;

const pageHost = ref(null);
const introHost = ref(null);
const introShown = ref(false);
const failed = ref(false);

let page = null;    // the invitation's frame on screen
let nextPage = null; // the one being drawn behind it
let introFrame = null;
let introTimer = 0;
let redrawTimer = 0;
let pageRun = 0;
let introRun = 0;
// The invitation is asked for once its closed intro is on screen: on a slow
// connection the two together kept the guest waiting for both.
let pageWaits = false;
// Filmed: whether the video began, and when the invitation started to show.
let begun = false;
let openedAt = 0;

// The guest scratched the date off: later drawings (another language) show it.
let dateOpen = false;
const covered = () => props.scratch && !dateOpen;

// What is in the page's form: a drawing in its place, or in another language, starts from it.
let reply = carriedReply(props.replyKey);
function keepReply(typed) {
  reply = typed;
  typedReply(props.replyKey, typed);
}

const plain = (value) => JSON.parse(JSON.stringify(value));

function context(extra) {
  return {
    lang: props.lang,
    data: plain(props.content),
    dear: props.dear,
    boja: props.variant,
    sign: props.sign,
    photo: props.photo || null,
    photos: [...props.photos],
    hide: [...props.hide],
    ...extra,
  };
}

function createFrame(host, html, ctx, title) {
  const frame = document.createElement('iframe');
  frame.className = 'animated__frame';
  frame.title = title;
  frame.setAttribute('allow', 'clipboard-write');
  // Before the page is loaded: its first script reads it.
  frame.__ivy = ctx;
  frame.srcdoc = html;
  host.appendChild(frame);
  return frame;
}

/** What the server's refusal means, in the guest's language (as RsvpForm). */
async function sendReply(payload) {
  try {
    await props.send(payload);
  } catch (e) {
    const status = e?.status ?? e?.response?.status;
    const key = status === 429 ? 'invitation.rsvpTooMany'
      : status === 422 ? 'invitation.rsvpClosed'
      : props.invitedPeople.length && status === 403 ? 'invitation.linkRefused' : 'invitation.rsvpError';
    throw Object.assign(new Error('rsvp'), { pkText: t(key) });
  }
}

/** A browser remembers a failed import, so it takes a new document; the editor keeps what is being written. */
function tryAgain() {
  if (props.isEditMode) drawAll();
  else window.location.reload();
}
/** The design's public example: its visitor has the other designs to go back to. */
const isExample = computed(() => route?.name === 'weddingInvitation' && !props.isEditMode && !['eventId', 'embed', 'preview'].some((key) => route.query[key]));

async function drawPage() {
  const run = ++pageRun;
  try {
    const html = await loadDesignPage(props.design, props.lang, !!props.sign, covered());
    if (run !== pageRun || !pageHost.value) return;
    nextPage?.remove();
    const waits = props.video || (!props.isEditMode && introShown.value);
    nextPage = createFrame(pageHost.value, html, context({
      wait: waits,
      // In the editor nothing moves: a redraw would replay the animations.
      still: props.isEditMode,
      edit: props.isEditMode,
      scratch: covered() ? {
        hint: t('invitation.scratch.hint'), show: t('invitation.scratch.show'), first: t('invitation.scratch.first'), edit: props.isEditMode,
      } : null,
      rsvp: {
        people: plain(props.invitedPeople), max: props.maxGuests, closed: props.rsvpClosed, notice: props.rsvpNotice, send: sendReply,
        meals: props.asksMeals, questions: plain(props.questions), answers: plain(props.previousAnswers),
        typed: reply, keep: props.replyKey ? keepReply : null,
      },
    }), props.title);
    nextPage.classList.add('animated__frame--next');
    failed.value = false;
  } catch (e) {
    if (run !== pageRun) return;
    console.error('Animated invitation could not be drawn:', e);
    failed.value = true;
    closeIntro();
  }
}

/** Who made the invitation and, under it, the song's author (animated/foot.js). */
function signFoot(frame) {
  const doc = frame?.contentDocument;
  const strip = footStrip(doc, props.design);
  if (!strip) return;
  const line = (name) => {
    const p = doc.createElement('p');
    p.dataset[name] = '';
    p.style.cssText = 'margin:0 auto;max-width:44ch;font:inherit;letter-spacing:inherit;text-transform:inherit;color:inherit';
    strip.append(p);
    return p;
  };
  const link = (href, text) => {
    const a = doc.createElement('a');
    Object.assign(a, { href, textContent: text, target: '_blank', rel: 'noopener' });
    a.style.color = 'inherit';
    return a;
  };
  const made = line('madeBy');
  made.style.fontSize = '13px';
  made.style.whiteSpace = 'nowrap';
  made.append(`${t('invitation.madeBy')} `, link(IVY_SITE.url, IVY_SITE.name));
  const track = trackById(props.music);
  if (track?.credit) {
    const { author, site, siteUrl, license, licenseUrl } = track.credit;
    const credit = line('musicCredit');
    credit.style.marginTop = '8px';
    credit.append(`${t('music.creditLabel')}: „${track.name}“, `, link(siteUrl, `${author} (${site})`), ', ', link(licenseUrl, license), `, ${t('music.adapted')}`);
  }
}

function addNote(frame) {
  const doc = frame?.contentDocument;
  const box = props.note && coverStrip(doc, props.design);
  if (!box) return;
  const words = doc.createElement('p');
  words.textContent = props.note.text;
  words.style.cssText = 'margin:0 auto;max-width:32ch;font:inherit;letter-spacing:inherit;text-transform:inherit;color:inherit;overflow-wrap:anywhere';
  box.append(words);
  if (!props.note.button) return;
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = props.note.button;
  button.style.cssText = 'min-height:48px;margin:26px auto 0;padding:0 26px;border:1px solid currentColor;border-radius:999px;background:transparent;font:inherit;font-size:16px;color:inherit;cursor:pointer';
  button.addEventListener('click', () => props.note.press());
  box.append(button);
}

function showNextPage() {
  signFoot(nextPage);
  addNote(nextPage);
  passKeysOn(nextPage, ['Escape']);
  const scroll = page?.contentWindow?.scrollY || 0;
  if (scroll) nextPage.contentWindow.scrollTo({ top: scroll, behavior: 'instant' });
  const old = page;
  page = nextPage;
  nextPage = null;
  page.classList.remove('animated__frame--next');
  old?.remove();
  // The intro was over (or skipped) before this page was ready.
  if (!introShown.value) letPageStart();
  if (props.video) {
    hideButtons(page);
    emit('drawn');
  }
}

function letPageStart() {
  if (props.video && !begun) return;
  openedAt ||= performance.now();
  page?.contentWindow?.postMessage({ pk: 'go' }, '*');
}

// What is put into the page's file itself, not handed to it.
const pageParts = () => `${props.lang}|${!!props.sign}`;
// What the closed intro shows, and what the one on screen was drawn from.
const introShows = () => JSON.stringify([props.design, props.variant, props.sign, props.lang, props.content.bride, props.content.groom, props.content.age, covered() ? '' : props.content.dateText, props.content.company, props.content.kind, props.content.tagline, props.content.school, props.content.klas, props.content.generation, props.dear, props.photo]);
let introDrawn = '';

async function drawIntro() {
  const run = ++introRun;
  clearTimeout(introTimer);
  introFrame?.remove();
  introFrame = null;
  introShown.value = !!props.intro && props.introVisible;
  if (!introShown.value) return;
  introTimer = setTimeout(finishIntro, props.video ? VIDEO_INTRO_READY_MS : INTRO_READY_MS);
  try {
    const asked = pageParts();
    const html = await loadIntroPage(props.intro, props.lang, !!props.sign);
    if (run !== introRun || !introHost.value) return;
    // The invitation arrived meanwhile with a sign or another language: this page lacks them.
    if (asked !== pageParts()) { drawIntro(); return; }
    introDrawn = introShows();
    introFrame = createFrame(introHost.value, html, context({
      t: introColours(props.design, props.variant),
      ...(covered() ? { data: plain(withoutDate(props.content)) } : {}),
    }), t('invitation.tapToOpen'));
  } catch (e) {
    if (run !== introRun) return;
    console.error('Intro could not be drawn:', e);
    finishIntro();
  }
}

/** Takes the intro away without telling the page it was watched. */
function closeIntro() {
  introRun++;
  drawWaitingPage();
  clearTimeout(introTimer);
  introFrame?.remove();
  introFrame = null;
  introShown.value = false;
}

function finishIntro() {
  if (!introShown.value) return;
  closeIntro();
  letPageStart();
  // The keyboard goes on in the invitation, not in a frame that is gone.
  if (!props.isEditMode) page?.focus({ preventScroll: true });
  emit('enter');
}

function drawWaitingPage() {
  if (!pageWaits) return;
  pageWaits = false;
  drawPage();
}

function drawAll() {
  drawIntro();
  pageWaits = introShown.value;
  if (!pageWaits) drawPage();
}

function onMessage(e) {
  const type = e.data?.pk;
  if (!type || !e.source) return;
  if (introFrame && e.source === introFrame.contentWindow) {
    if (type === 'ready') {
      clearTimeout(introTimer);
      drawWaitingPage();
      if (props.video) hideButtons(introFrame);
      onFrameTap(introFrame, () => emit('tap'));
      passKeysOn(introFrame);
    }
    else if (type === 'open') letPageStart();
    else if (type === 'finish') finishIntro();
    return;
  }
  if (nextPage && e.source === nextPage.contentWindow) {
    if (type === 'ready') showNextPage();
    return;
  }
  if (page && e.source === page.contentWindow && type === 'date') {
    dateOpen = true;
    emit('date-seen');
    return;
  }
  if (page && e.source === page.contentWindow && type === 'edit') {
    emit('edit', { key: sectionOf(e.data), sec: e.data.sec });
  }
}

// "Skip" of the opening, the programme's map and calendar, and the way to see the date without scratching.
const BUTTONS = '#skip,[data-sec="program"] a,[data-sec="program"] button,.ivg-kopce.ivg-kopce.ivg-kopce';

/** In a video nobody can press them. */
function hideButtons(frame) {
  const style = frame.contentDocument.createElement('style');
  style.textContent = `${BUTTONS}{display:none!important}`;
  frame.contentDocument.head.append(style);
}

/** The editor's section behind a part of the page. */
function sectionOf({ sec, item }) {
  if (sec === 'program') return item === 'agenda' ? 'agendaList' : item === 'info' ? 'info' : 'details';
  return { hero: 'hero', story: 'ourStoryList', gallery: 'collage', rsvp: 'rsvp', speakers: 'company' }[sec] || 'info';
}

/** The tap that opens a filmed invitation; without an opening it just starts. */
function begin() {
  begun = true;
  const doc = introShown.value ? introFrame?.contentDocument : null;
  if (!doc) { letPageStart(); return; }
  const { innerWidth: w, innerHeight: h } = introFrame.contentWindow;
  const point = { bubbles: true, cancelable: true, composed: true, view: introFrame.contentWindow, clientX: w / 2, clientY: h / 2 };
  const on = doc.elementFromPoint(w / 2, h / 2) || doc.body;
  on.dispatchEvent(new PointerEvent('pointerdown', point));
  on.dispatchEvent(new PointerEvent('pointerup', point));
  on.dispatchEvent(new MouseEvent('click', point));
}

defineExpose({ begin, page: () => page, opened: () => openedAt });

function redraw() {
  // Not asked for yet: it will be drawn from what is known by then.
  if (pageWaits) return;
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(drawPage, REDRAW_MS);
}

watch(() => props.music, () => signFoot(page));
watch(() => props.note && `${props.note.button}|${props.note.text}`, () => addNote(page));
// Every "preview as guest" starts with the date covered.
watch(() => props.isEditMode, () => { dateOpen = false; }, { flush: 'sync' });

onMounted(() => {
  window.addEventListener('message', onMessage);
  drawAll();
});
onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage);
  clearTimeout(introTimer);
  clearTimeout(redrawTimer);
  pageRun++;
  introRun++;
});

// What the page is drawn from. Compared as text: the content is computed anew
// on every edit, also when nothing in it changed.
watch(
  () => JSON.stringify([
    props.design, props.variant, props.sign, props.scratch, props.lang, props.content, props.dear, props.hide, props.photo, props.photos,
    props.isEditMode, props.invitedPeople, props.maxGuests, props.rsvpClosed, props.rsvpNotice, props.asksMeals, props.questions, props.previousAnswers,
  ]),
  redraw,
);
watch(() => [props.intro, props.introVisible], ([intro, visible], [oldIntro, wasVisible]) => {
  // "enter" from here comes back as introVisible = false: already gone.
  if (intro === oldIntro && visible === wasVisible) return;
  if (!visible || !intro) {
    if (introShown.value) finishIntro();
    return;
  }
  drawIntro();
});
// The closed intro shows the names and the colours too: typed under it, drawn again.
let introRedrawTimer = 0;
watch(
  introShows,
  () => {
    if (!introShown.value) return;
    clearTimeout(introRedrawTimer);
    introRedrawTimer = setTimeout(() => { if (introShown.value && introShows() !== introDrawn) drawIntro(); }, REDRAW_MS);
  },
);
onBeforeUnmount(() => clearTimeout(introRedrawTimer));
</script>

<style scoped>
.animated {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: var(--root-bg, #fff);
}
.animated__layer {
  position: absolute;
  inset: 0;
}
.animated :deep(.animated__frame) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
  color-scheme: normal;
}
.animated :deep(.animated__frame--next) {
  opacity: 0;
  pointer-events: none;
}
.animated__edit-intro {
  position: absolute;
  top: 0;
  right: 0;
  width: 100%;
  z-index: 2;
}
.animated__failed {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 16px;
  margin: 0;
  padding: 24px;
  text-align: center;
  color: var(--theme-text, #1f2937);
}
.animated__failed a { color: inherit; min-height: 44px; display: grid; align-items: center; }
.animated__failed button {
  min-height: 44px;
  padding: 0 20px;
  border: 1px solid currentColor;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
</style>
