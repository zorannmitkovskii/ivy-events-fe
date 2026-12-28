/**
 * The animated invitations: whole-page HTML designs, each with its own opening
 * animations ("intros") and four colourings.
 *
 * Unlike the other designs they are not built from Vue components: a design is
 * one self-contained page (`pages/designs/<id>.html`), drawn in an iframe of
 * this origin by `components/invitations/animated/AnimatedInvitation.vue` with
 * the event's own content (`content.js`). Here is what the rest of the app
 * asks about them: which design and intro ids exist, and the colouring an
 * invitation is saved with.
 */
import { ANIMATED_DESIGNS, ANIMATED_INTROS } from '@/animated/designs.js';

/** The preset family of every animated design. */
export const ANIMATED_FAMILY = 'animated';
/** `entry.type` of an animated design's opening; `entry.design` is the intro id. */
export const INTRO_ENTRY_TYPE = 'intro';
/** How many photos a design's gallery takes (the collage slots). */
export const ANIMATED_GALLERY_MAX = 6;

export function isAnimatedDesign(id) {
  return Object.hasOwn(ANIMATED_DESIGNS, id || '');
}

/** Sold with the two higher packages (the server's `invitation_templates.premium`). */
export function isPremiumDesign(id) {
  return isAnimatedDesign(id) && !!ANIMATED_DESIGNS[id].premium;
}

/** Its date can be hidden until the guest scratches it off (TD-18 §7). */
export function takesScratch(id) {
  return isAnimatedDesign(id) && !!ANIMATED_DESIGNS[id].scratch;
}

/** Has a place for the couple's sign (config/signLooks.js). */
export function takesSign(id) {
  return isAnimatedDesign(id) && !!ANIMATED_DESIGNS[id].sign;
}

const inLang = (names, lang) => names?.[lang] || names?.en || '';

/** The intros offered with a design, the default first. */
export function introsOf(designId, lang = 'mk') {
  return (ANIMATED_DESIGNS[designId]?.intros || []).map((id) => ({ id, name: inLang(ANIMATED_INTROS[id], lang) }));
}

/** The saved intro when it is one of the design's, else the design's default. */
export function introFor(designId, entryType, entryDesign) {
  const intros = ANIMATED_DESIGNS[designId]?.intros || [];
  return entryType === INTRO_ENTRY_TYPE && intros.includes(entryDesign) ? entryDesign : intros[0] || '';
}

/** The look (as the invitation saves it) of one colouring. */
export function lookOfVariant(designId, number) {
  const v = ANIMATED_DESIGNS[designId]?.variants?.[number - 1];
  if (!v) return null;
  const { paper, ink, accent, metal, soft } = v.t;
  return {
    rootBg: paper,
    palette: { accent, secondary: metal, text: ink },
    cardStyle: { sectionBg: soft, cardBg: paper },
    buttonStyle: { bg: accent, text: '#ffffff' },
  };
}

/** The colourings offered with a design: number (1–4), name, swatches. */
export function variantsOf(designId, lang = 'mk') {
  return (ANIMATED_DESIGNS[designId]?.variants || []).map((v, i) => ({
    number: i + 1, name: inLang(v.name, lang), swatches: v.sw,
  }));
}

const rgb = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
};
const distance = (a, b) => {
  const x = rgb(a), y = rgb(b);
  return x && y ? x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) : 3 * 255 ** 2;
};

/**
 * Which colouring a saved look is (1–4). A look is saved as its colours, so an
 * invitation keeps the nearest one even if a design's shades are retouched
 * later; colours that belong to no colouring of it open as the nearest too.
 */
export function variantOfLook(designId, { rootBg, palette } = {}) {
  let best = 1, least = Infinity;
  (ANIMATED_DESIGNS[designId]?.variants || []).forEach(({ t }, i) => {
    const d = distance(t.paper, rootBg) + distance(t.accent, palette?.accent)
      + distance(t.metal, palette?.secondary) + distance(t.ink, palette?.text);
    if (d < least) { least = d; best = i + 1; }
  });
  return best;
}

/** The six colours the intro is painted with, from the invitation's colouring. */
export function introColours(designId, number) {
  const variants = ANIMATED_DESIGNS[designId]?.variants || [];
  return (variants[number - 1] || variants[0])?.t || null;
}

export { ANIMATED_DESIGNS, ANIMATED_INTROS };
