<template>
  <div class="intro-entry" data-testid="entry-intro" :data-intro="intro">
    <div ref="host" class="intro-entry__host" />
    <div v-if="isEditMode" class="intro-entry__edit"><slot name="edit-button" /></div>
  </div>
</template>

<script setup>
/*
 * One of the animated collection's intros (src/animated/pages/intros) over an
 * invitation built from components. The page is see-through: it says when the
 * invitation under it starts to show ("open") and when it is over ("finish").
 * The same messages as in AnimatedInvitation.vue.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { loadIntroPage } from '@/animated/pages.js';
import { onFrameTap, passKeysOn } from '@/utils/frameTap';

const props = defineProps({
  intro: { type: String, required: true },
  lang: { type: String, default: 'mk' },
  /** animated/content.js buildContent: the names, initials and the date. */
  content: { type: Object, required: true },
  dear: { type: String, default: '' },
  /** entryColours() */
  colours: { type: Object, required: true },
  photo: { type: String, default: '' },
  title: { type: String, default: '' },
  isEditMode: { type: Boolean, default: false },
});
const emit = defineEmits(['tap', 'enter', 'fading']);

// An intro that does not come up in this time never blocks the invitation.
const READY_MS = 8000;
const REDRAW_MS = 350;

const host = ref(null);
let frame = null;
let run = 0;
let readyTimer = 0;
let redrawTimer = 0;
let started = false;
let drawn = ''; // what the closed intro on screen shows

const shown = () => JSON.stringify([props.intro, props.lang, props.content, props.dear, props.colours, props.photo]);

function finish() {
  run++;
  clearTimeout(readyTimer);
  emit('enter');
}

async function draw() {
  const mine = ++run;
  started = false;
  clearTimeout(readyTimer);
  readyTimer = setTimeout(finish, READY_MS);
  try {
    const html = await loadIntroPage(props.intro, props.lang);
    if (mine !== run || !host.value) return;
    frame?.remove();
    drawn = shown();
    frame = document.createElement('iframe');
    frame.className = 'intro-entry__frame';
    frame.title = props.title;
    // Before the page is loaded: its first script reads it.
    frame.__ivy = JSON.parse(JSON.stringify({
      lang: props.lang, data: props.content, dear: props.dear, t: props.colours, photo: props.photo || null, photos: [],
    }));
    frame.srcdoc = html;
    host.value.appendChild(frame);
  } catch (e) {
    if (mine !== run) return;
    console.error('Opening could not be drawn:', e);
    finish();
  }
}

function onMessage(e) {
  if (!frame || !e.source || e.source !== frame.contentWindow) return;
  const type = e.data?.pk;
  if (type === 'ready') {
    clearTimeout(readyTimer);
    onFrameTap(frame, () => emit('tap'));
    passKeysOn(frame);
  }
  else if (type === 'open') { started = true; emit('fading'); }
  else if (type === 'finish') finish();
}

onMounted(() => {
  window.addEventListener('message', onMessage);
  draw();
});
onBeforeUnmount(() => {
  run++;
  window.removeEventListener('message', onMessage);
  clearTimeout(readyTimer);
  clearTimeout(redrawTimer);
});

// The closed intro shows the names, the greeting and the colours: drawn again
// when they change, but not under a guest who already tapped.
watch(
  shown,
  () => {
    if (started) return;
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => { if (!started && shown() !== drawn) draw(); }, REDRAW_MS);
  },
);

defineExpose({ enterSite: finish });
</script>

<style scoped>
.intro-entry {
  position: fixed;
  inset: 0;
  z-index: 100;
}
.intro-entry__host { position: absolute; inset: 0; }
.intro-entry :deep(.intro-entry__frame) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
  color-scheme: normal;
}
.intro-entry__edit :deep(.section-edit-btn) {
  /* The intro's own "Skip" is on the right. */
  right: auto;
  left: 12px;
}
</style>
