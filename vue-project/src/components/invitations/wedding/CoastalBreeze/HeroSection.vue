<template>
  <section class="hero" :style="cssVars">
    <div class="hero-inner">
      <div class="hero-image-col">
        <div class="hero-image-wrap">
          <img v-if="photoUrl" :src="photoUrl" :alt="groomName ? brideName + ' & ' + groomName : brideName" class="hero-img" />
          <div class="hero-image-overlay"></div>
        </div>
      </div>

      <div class="hero-text-col">
        <p class="hero-label">{{ labelText }}</p>
        <h1 class="hero-names">{{ brideName }}<template v-if="groomName">{{ " " }}<span class="names-tail">&amp; {{ groomName }}</span></template></h1>
        <div class="hero-divider"></div>

        <div class="hero-details">
          <p class="detail-primary">{{ weddingDate }}</p>
          <p v-if="venue" class="detail-secondary">{{ venue }}</p>
          <p v-if="location" class="detail-muted">{{ location }}</p>
          <a v-if="mapUrl" :href="mapUrl" target="_blank" rel="noopener" class="map-link" :aria-label="mapLabel">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            <span>{{ mapLabel }}</span>
          </a>
        </div>

        <div class="hero-cta-wrap">
          <a href="#rsvp-section" class="hero-cta" @click.prevent="scrollToRsvp">
            {{ ctaLabel }}
          </a>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  brideName: { type: String, required: true },
  groomName: { type: String, required: true },
  weddingDate: { type: String, default: '' },
  time: { type: String, default: '' },
  venue: { type: String, default: '' },
  location: { type: String, default: '' },
  mapUrl: { type: String, default: '' },
  photoUrl: { type: String, default: '' },
  labelText: { type: String, default: "You're Invited" },
  ctaLabel: { type: String, default: 'RSVP' },
  mapLabel: { type: String, default: 'View on Map' },
  accentColor: { type: String, default: '#dbeafe' },
  accentHover: { type: String, default: '#bfdbfe' },
  dividerColor: { type: String, default: '#fda4af' },
  headingFont: { type: String, default: 'inherit' },
  bodyFont: { type: String, default: 'inherit' },
});

const cssVars = computed(() => ({
  '--hero-heading-font': props.headingFont,
  '--hero-body-font': props.bodyFont,
  '--hero-accent': props.accentColor,
  '--hero-accent-hover': props.accentHover,
  '--hero-divider': props.dividerColor,
}));

function scrollToRsvp() {
  const el = document.getElementById('rsvp-section');
  if (el) el.scrollIntoView({ behavior: 'smooth' });
}
</script>

<style scoped>
.names-tail {
  /* "&" stays with the second name and never ends a line alone (TD-07 §11.3). */
  white-space: nowrap;
}

.hero-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 0 48px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 40px;
}

/* Image column */
.hero-image-col {
  width: 100%;
}

.hero-image-wrap {
  position: relative;
  overflow: hidden;
  aspect-ratio: 3 / 4;
}

.hero-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.hero-image-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(219, 234, 254, 0.3), transparent);
}

/* Text column */
.hero-text-col {
  width: 100%;
  text-align: center;
  padding: 0 24px;
}

.hero-label {
  font-family: var(--hero-body-font);
  font-size: 13px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.2em;
  color: var(--theme-text-muted, var(--ink-3));
  margin: 0 0 16px;
}

.hero-names {
  font-family: var(--hero-heading-font);
  font-size: clamp(34px, 11vw, 52px);
  font-weight: 400;
  color: var(--theme-text, var(--ink));
  margin: 0 0 16px;
  line-height: 1.1;
}

.hero-divider {
  width: 64px;
  height: 1px;
  background: var(--hero-divider);
  margin: 0 auto 32px;
}

.hero-details {
  margin-bottom: 32px;
}

.detail-primary {
  font-family: var(--hero-body-font);
  font-size: 18px;
  color: var(--theme-text, var(--ink-2));
  margin: 0 0 8px;
}

.detail-secondary {
  font-family: var(--hero-body-font);
  font-size: 16px;
  color: var(--theme-text-muted, var(--ink-3));
  margin: 0 0 4px;
}

.detail-muted {
  font-family: var(--hero-body-font);
  font-size: 14px;
  color: var(--theme-text-muted, var(--ink-4));
  margin: 0;
}

.map-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 12px auto 0;
  padding: 8px 16px;
  font-family: var(--hero-body-font);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--theme-text, #333);
  background: color-mix(in srgb, var(--hero-accent, #dbeafe) 40%, transparent);
  border: 1px solid color-mix(in srgb, var(--hero-accent, #dbeafe) 70%, transparent);
  border-radius: 999px;
  text-decoration: none;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
  cursor: pointer;
  white-space: nowrap;
}

.map-link svg {
  flex-shrink: 0;
}

.map-link:hover {
  background: var(--hero-accent, #dbeafe);
  border-color: var(--hero-accent-hover, #bfdbfe);
  transform: translateY(-1px);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
}

.map-link:active {
  transform: translateY(0);
  box-shadow: none;
}

.map-link:focus-visible {
  outline: 2px solid var(--hero-accent-hover, #bfdbfe);
  outline-offset: 2px;
}

.hero-cta-wrap {
  padding-top: 16px;
}

.hero-cta {
  display: block;
  padding: 16px 40px;
  /* The design's button colour, as the RSVP form's, with a label that reads on it. */
  background: var(--btn-bg, var(--hero-accent));
  color: var(--btn-text, var(--ink-2));
  font-family: var(--hero-body-font);
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-decoration: none;
  border-radius: 8px;
  transition: background 0.3s ease;
}

.hero-cta:hover {
  filter: brightness(1.08);
}

@container (min-width: 600px) {
  .hero-inner {
    padding: 48px 32px;
  }

  .hero-image-wrap {
    border-radius: 24px;
    box-shadow: 0px 4px 20px rgba(0, 0, 0, 0.08);
    aspect-ratio: 4 / 5;
    max-height: 600px;
  }

  .hero-text-col {
    padding: 0;
  }
}

@container (min-width: 1024px) {
  .hero-inner {
    flex-direction: row;
    gap: 64px;
    padding: 96px 24px;
  }

  .hero-image-col {
    width: 50%;
  }

  .hero-image-wrap {
    border-radius: 24px;
    box-shadow: 0px 4px 20px rgba(0, 0, 0, 0.08);
    aspect-ratio: 3 / 4;
    max-height: 600px;
  }

  .hero-text-col {
    width: 50%;
    text-align: left;
  }

  .hero-names {
    font-size: 68px;
  }

  .hero-divider {
    margin: 0 0 32px;
  }
}
</style>
