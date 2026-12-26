/**
 * Who made the invitation and the song's author, under the invitation's own
 * foot: on the invitation's background and in its text colour, as one more line
 * of it. After the foot, not in it: many feet end in a drawing the words would
 * be lost on.
 */

const rgb = (colour) => {
  const m = /^rgba?\(([^)]+)\)$/.exec(colour || '');
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return { c: [r, g, b], a };
};
const lum = (c) => {
  const f = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/**
 * Where the page's colours do not tell what the words are on: the paper lies
 * over the desk ("own": the invitation's text colour is right), or a texture
 * darkens the background ("strong": black or white, whichever reads).
 */
const INK = { parchment: 'own', 'letterpress-crest': 'strong', 'grad-library': 'strong' };

/** What is behind the element: the nearest background of its own or above it. Null: a gradient only. */
function backgroundOf(el, view) {
  for (let e = el; e; e = e.parentElement) {
    const style = view.getComputedStyle(e);
    const c = rgb(style.backgroundColor);
    if (c && c.a > 0.5) return c.c;
    if (style.backgroundImage?.includes('gradient')) return null;
  }
  return [255, 255, 255];
}

/**
 * The empty strip the lines are put in, drawn anew every time.
 *
 * @param {Document} doc the invitation's page
 * @param {string} [design] its id
 * @returns {HTMLElement|null} null when the page has no foot
 */
export function footStrip(doc, design = '') {
  const foot = doc?.querySelector('footer[data-sec="foot"]');
  if (!foot) return null;
  doc.querySelector('[data-ivy-foot]')?.remove();
  const box = doc.createElement('div');
  box.dataset.ivyFoot = '';
  // The bottom is clear of the sound button.
  box.style.cssText = 'position:relative;z-index:2;box-sizing:border-box;width:100%;margin:0;padding:22px 24px 64px;text-align:center;font:400 12px/1.5 system-ui,sans-serif;letter-spacing:normal;text-transform:none;text-shadow:none';
  foot.after(box);
  const view = doc.defaultView;
  const ink = rgb(view.getComputedStyle(box).color)?.c;
  const paper = backgroundOf(box, view);
  // A page whose sections each set their own text colour may leave the body's unread.
  const rule = INK[design];
  if (paper && ink && rule !== 'own' && (rule === 'strong' || contrast(ink, paper) < 4.5)) {
    box.style.color = contrast([255, 255, 255], paper) > contrast([17, 17, 17], paper) ? '#ffffff' : '#111111';
  }
  return box;
}
