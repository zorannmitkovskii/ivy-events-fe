import { DESIGN_PRESETS } from '@/config/designPresets/index.js';
import { isAdultBirthday } from '@/animated/presets.js';

/**
 * What a search engine is told about the design catalogue and each design's
 * own demo page.
 *
 * Every demo used to carry one title, "Invitation preview": 296 addresses a
 * search engine could not tell apart, so none of them was a result for
 * "wedding invitation" or "birthday invitation". The title now names the design
 * and the occasion it is for.
 */

/** Query keys that mean the page is somebody's invitation, an edit or a preview: not the design's demo. */
const NOT_A_DEMO = ['eventId', 'edit', 'preview', 'isPrivate', 'design', 'token'];

/** Catalogue categories that have their own page: /designs/wedding, /designs/baby-shower. */
export const categorySlug = (category) => String(category || '').toLowerCase().replace(/_/g, '-');
export const categoryOfSlug = (slug) => String(slug || '').toUpperCase().replace(/-/g, '_');

/** The categories the catalogue pages have copy for (seo.designsCategory.*, designs.byCategory.*). */
export const CATEGORY_PAGES = ['WEDDING', 'BIRTHDAY', 'PROM', 'GRADUATION', 'CORPORATE'];
export const hasCategoryPage = (category) => CATEGORY_PAGES.includes(category);

/**
 * Which copy a design's demo gets: `wedding`, `birthday` (a grown-up's),
 * `birthdayKids`, `prom`, `graduation` or `corporate`. A design with no
 * category is a wedding design (the first collections were only weddings).
 */
export function designSeoKind(designId) {
  const preset = DESIGN_PRESETS[designId];
  if (!preset) return null;
  switch (preset.category || 'WEDDING') {
    case 'WEDDING': return 'wedding';
    case 'BIRTHDAY': return isAdultBirthday(designId) ? 'birthday' : 'birthdayKids';
    case 'PROM': return 'prom';
    case 'GRADUATION': return 'graduation';
    case 'CORPORATE': return 'corporate';
    default: return null;
  }
}

/**
 * The i18n key and its values for a route's SEO copy, when the route name
 * alone does not say enough. Null for every other route.
 */
export function designSeoCopy(route) {
  if (route.name === 'designsCategory') {
    const category = categoryOfSlug(route.params?.category);
    return hasCategoryPage(category) ? { base: `seo.designsCategory.${category}`, values: {} } : null;
  }
  if (route.name !== 'weddingInvitation') return null;
  if (NOT_A_DEMO.some((key) => route.query?.[key] != null)) return null;
  const kind = designSeoKind(route.params?.design);
  if (!kind) return null;
  return { base: `seo.designDemo.${kind}`, values: { design: DESIGN_PRESETS[route.params.design].name } };
}
