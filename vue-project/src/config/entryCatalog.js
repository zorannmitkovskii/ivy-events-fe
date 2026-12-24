/**
 * The opening animations of the designs that are not animated pages
 * (TD-07 §7.1). `entry.type` names one of them; `entry.design` is no longer
 * used here (it stays the intro's id for the animated designs, src/animated).
 *
 * Four of them are the animated collection's own intros, drawn in the
 * invitation's colours; typography and gallery are components of this app.
 */
import { INTRO_ENTRY_TYPE } from '@/animated';
import { checkContrast } from '@/composables/useBrandContrast';

export const ENTRY_TYPES = Object.freeze(['envelope', 'doors', 'curtain', 'waves', 'typography', 'gallery']);
export const DEFAULT_ENTRY = 'envelope';

/** The collection's intro that draws a type (animated/pages/intros). */
export const ENTRY_INTROS = Object.freeze({
  envelope: 'envelope-crack',
  doors: 'doors',
  curtain: 'curtain',
  waves: 'waves',
});

/** The openings before TD-07, by their `entry.type`. */
const OLD_TYPES = { envelop: 'envelope', wax: 'envelope', heart: 'envelope', door: 'doors', gallery: 'gallery' };

/**
 * A saved opening as it is drawn today: every old one becomes the nearest new
 * one, an unknown one the envelope. An animated design's intro is left as it is.
 *
 * @param {{ type?: string, design?: string } | null} entry
 * @returns {{ type: string, design: string }}
 */
export function normalizeEntry({ type, design } = {}) {
  if (type === INTRO_ENTRY_TYPE) return { type, design: design || '' };
  if (type === 'door' && /curtain/.test(design || '')) return { type: 'curtain', design: '' };
  const known = ENTRY_TYPES.includes(type) ? type : Object.hasOwn(OLD_TYPES, type || '') && OLD_TYPES[type];
  return { type: known || DEFAULT_ENTRY, design: '' };
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const hexOr = (...colours) => colours.find((c) => HEX.test(c || ''));

const channels = (hex) => {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16));
};

/** `hex` made darker until white reads on it at `ratio`. */
function deepened(hex, ratio) {
  const rgb = channels(hex);
  for (let k = 1; k > 0.1; k -= 0.05) {
    const next = `#${rgb.map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('')}`;
    if ((checkContrast('#ffffff', next).ratio ?? 0) >= ratio) return next;
  }
  return '#1f1f1f';
}

// Wood and velvet carry the names on them, shaded by their own folds and grain:
// a pale accent there leaves the names hard to read.
const ON_ACCENT = ['doors', 'curtain'];

/** The six colours an opening is painted with, from the invitation's own look. */
export function entryColours({ rootBg, palette = {}, cardStyle = {} } = {}, type = '') {
  const accent = hexOr(palette.accent, '#c9b28f');
  return {
    scene: hexOr(cardStyle.sectionBg, rootBg, '#f3f1ec'),
    paper: hexOr(cardStyle.cardBg, rootBg, '#ffffff'),
    ink: hexOr(palette.text, '#1f2937'),
    accent: ON_ACCENT.includes(type) ? deepened(accent, 7) : accent,
    metal: hexOr(palette.secondary, palette.accent, '#c2924a'),
    soft: hexOr(cardStyle.sectionBg, rootBg, '#f3f1ec'),
  };
}
