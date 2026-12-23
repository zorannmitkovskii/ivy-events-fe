import { checkContrast } from '@/composables/useBrandContrast';

/** #abc → #aabbcc; anything else as it is. */
function fullHex(value) {
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(typeof value === 'string' ? value.trim() : '');
  return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : value;
}

const LIGHT = '#ffffff';
const DARK = '#1f2328';

/**
 * The label colour for a button of colour `bg` (TD-07 §11.4): the design's own
 * `preferred` text when it reads at WCAG 4.5:1, otherwise white or dark,
 * whichever reads better. A colour that is not a plain hex (a gradient, rgba)
 * cannot be measured, so the preferred text stays.
 */
export function readableText(bg, preferred = LIGHT) {
  const back = fullHex(bg);
  const own = checkContrast(fullHex(preferred), back);
  if (own.ratio === null || own.passes) return preferred;
  const light = checkContrast(LIGHT, back).ratio ?? 0;
  const dark = checkContrast(DARK, back).ratio ?? 0;
  return light >= dark ? LIGHT : DARK;
}
