/**
 * The animated designs as the app holds them: every design's name, category
 * and openings from the start, its four colourings (`variants`) once asked for.
 *
 * The colourings are most of the catalogue, and a guest needs one design's. The
 * router asks before it opens a page (`loadLook` for an invitation being looked
 * at, `loadAllLooks` for every other page), so a page finds them there and reads
 * them as before. Cut out of catalog.js by vite/guestParts.js; unit tests get
 * designs.eager.js.
 */
import designs from 'virtual:designs';
import files from 'virtual:design-look-files';

export const ANIMATED_DESIGNS = designs;
/** Opening id -> its name per language; filled with the colourings of all designs. */
export const ANIMATED_INTROS = {};

const put = (id, variants) => { ANIMATED_DESIGNS[id].variants ??= variants; };

/** One design's colourings; nothing for a design that is not animated. */
export async function loadLook(id) {
  if (!Object.hasOwn(ANIMATED_DESIGNS, id || '') || ANIMATED_DESIGNS[id].variants) return;
  put(id, (await files[id]()).default);
}

let all = null;
export function loadAllLooks() {
  all ??= import('virtual:design-looks').then(({ looks, intros }) => {
    for (const [id, variants] of Object.entries(looks)) put(id, variants);
    Object.assign(ANIMATED_INTROS, intros);
  }).catch((err) => { all = null; throw err; });
  return all;
}
