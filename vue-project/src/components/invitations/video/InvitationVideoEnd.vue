<template>
  <!-- The last three seconds of the invitation's video (TD-20): in the design's colours. -->
  <section class="video-end" :style="paint" data-testid="video-end">
    <p v-if="names.length" class="video-end__names" :class="{ 'video-end__names--long': longest > 14 }">
      <span v-for="(name, i) in names" :key="i"><i v-if="i">&amp;</i>{{ name }}</span>
    </p>
    <span class="video-end__line" aria-hidden="true"></span>
    <p v-if="readable" class="video-end__open">{{ t('invitation.video.open') }}</p>
    <p v-if="readable" class="video-end__address" :class="{ 'video-end__address--long': address.length > 34 }">{{ address }}</p>
    <p class="video-end__made">{{ IVY_SITE.name }}</p>
  </section>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { introColours } from '@/animated';
import { readableText } from '@/utils/contrast.js';
import { IVY_SITE } from '@/config/ivySite.js';

const props = defineProps({
  design: { type: String, required: true },
  variant: { type: Number, default: 1 },
  names: { type: Array, default: () => [] },
  /** As it is read: "eva-i-pavle.ivyevents.mk" */
  address: { type: String, default: '' },
});
const emit = defineEmits(['ready']);
const { t } = useI18n();

const FONTS = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Montserrat:wght@500;600&display=block';

// Asked for ahead: a hidden card would ask for its letters only once it is on screen.
onMounted(async () => {
  try {
    await new Promise((done, fail) => {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONTS, onload: done, onerror: fail });
      document.head.append(link);
    });
    const text = `${props.names.join('')}&${t('invitation.video.open')}${props.address}${IVY_SITE.name}`;
    await Promise.all(['500 20px "Cormorant Garamond"', '600 20px "Cormorant Garamond"', '500 20px Montserrat', '600 20px Montserrat']
      .map((font) => document.fonts.load(font, text)));
  } catch {
    // The card stands in the fallback letters.
  }
  emit('ready');
});

// A long link with the event's id cannot be read off a video: it is sent along with it.
const readable = computed(() => !!props.address && !props.address.includes('/'));

const longest = computed(() => Math.max(0, ...props.names.map((name) => name.length)));

const paint = computed(() => {
  const c = introColours(props.design, props.variant) || {};
  const paper = c.paper || '#fbf8f1';
  const accent = c.accent || '#2f4a3a';
  return {
    '--end-paper': paper,
    '--end-ink': readableText(paper, c.ink || '#1f2937'),
    '--end-accent': accent,
    '--end-on-accent': readableText(accent, paper),
  };
});
</script>

<style scoped>
.video-end {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 32px 28px;
  background: var(--end-paper);
  color: var(--end-ink);
  text-align: center;
  animation: video-end-in 0.6s ease-out both;
}
.video-end p { margin: 0; }
.video-end__names {
  /* It has every Macedonian and Albanian letter. */
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-weight: 600;
  font-size: 50px;
  line-height: 1.08;
  overflow-wrap: anywhere;
}
.video-end__names--long { font-size: 34px; }
.video-end__names span { display: block; }
.video-end__names i { display: block; font-size: 0.6em; font-weight: 500; opacity: 0.75; }
.video-end__line { width: 56px; height: 1px; background: var(--end-accent); }
.video-end__open {
  font-family: 'Montserrat', Arial, sans-serif;
  font-size: 19px;
  font-weight: 600;
}
.video-end__address {
  max-width: 100%;
  padding: 13px 20px;
  border-radius: 999px;
  background: var(--end-accent);
  color: var(--end-on-accent);
  font-family: 'Montserrat', Arial, sans-serif;
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.video-end__address--long {
  padding: 12px 14px;
  font-size: 13px;
}
.video-end__made {
  position: absolute;
  right: 0;
  bottom: 40px;
  left: 0;
  font-family: 'Montserrat', Arial, sans-serif;
  font-size: 15px;
  font-weight: 600;
  opacity: 0.8;
}
@keyframes video-end-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
