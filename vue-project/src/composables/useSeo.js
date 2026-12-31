import { watch } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { applySeo } from '@/composables/useDocumentSeo';
import { breadcrumbList } from '@/utils/breadcrumbs';
import { categorySlug, designNameKey, designSeoCopy, designSeoText, hasCategoryPage, isPersonalInvitation } from '@/utils/designSeo';
import { sharePicture } from '@/config/sharePictures';
import { DESIGN_PRESETS } from '@/config/designPresets/index.js';

export const SITE_NAME = 'Ivy Events';
export const BASE_URL = (import.meta.env.VITE_PUBLIC_BASE_URL || 'https://ivyevents.mk').replace(/\/$/, '');
const LANGS = ['mk', 'en', 'sq'];
const DEFAULT_LANG = 'mk';
const LANG_PREFIX = /^\/(mk|en|sq)(?=\/|$)/;

/**
 * What kind of page a route is, as far as a search engine is concerned.
 *
 * - `server`: the page asks the API for its own tags (a blog post, a vendor).
 *   Only a neutral baseline is written on arrival; the page overwrites it.
 * - `private`: signed-in screens, auth forms and anything opened with a
 *   guest's token. Titled, but `noindex` and without hreflang — an address
 *   nobody can open without an account is not a search result.
 * - `public`: everything else.
 *
 * Read from every matched record, so a child inherits its shell's meta.
 */
export function seoModeFor(route) {
  const metas = (route.matched || []).map((record) => record.meta || {});
  if (metas.some((meta) => meta.seo === 'server')) return 'server';
  // Somebody's invitation is found by its link, not by a search.
  if (isPersonalInvitation(route)) return 'private';
  if (metas.some((meta) => meta.seo === 'private' || meta.requiresAuth || meta.guestOnly)) return 'private';
  return 'public';
}

/** The address a page names as its own: two with the same content name one of them (`meta.canonical`). */
export function canonicalPath(route, locale) {
  const canonical = (route.matched || []).map((record) => record.meta?.canonical).find(Boolean);
  return canonical ? `/${locale}/${canonical}` : route.path;
}

/**
 * The one writer of the document head for route-level SEO.
 *
 * Tags go through `applySeo`, the same code the server-driven pages use, so
 * both kinds of page set and clear the same tags the same way. Before this,
 * two implementations wrote the head: this one wiped the blog's hreflang and
 * replaced its title on every language switch.
 */
export function useSeo() {
  const route = useRoute();
  const { t, te, locale } = useI18n();

  /*
    Only public pages carry SEO copy. `te` checks first, quietly, in the page's
    language and in the English fallback — asking `t` for a missing key made
    vue-i18n warn on every navigation, and a nameless route asked for
    `seo.undefined`.
  */
  const hasKey = (key) => te(key) || te(key, 'en');
  const copy = (field) => {
    // A design's demo and a catalogue category name themselves (designSeo.js);
    // every other page is described by its route name.
    const own = designSeoCopy(route);
    if (own && hasKey(`${own.base}.${field}`)) return designSeoText(own, field, { t, te });
    const key = `seo.${String(route.name)}.${field}`;
    return route.name && hasKey(key) ? t(key) : null;
  };

  let lastRouteName;

  function update() {
    const mode = seoModeFor(route);
    const entering = route.name !== lastRouteName;
    lastRouteName = route.name;
    document.documentElement.lang = locale.value;

    // A server page reused across a language switch keeps what it set.
    if (mode === 'server' && !entering) return;

    const ownTitle = copy('title');
    const title = ownTitle ? `${ownTitle} | ${SITE_NAME}` : SITE_NAME;
    const isPublic = mode === 'public';

    const path = canonicalPath(route, locale.value);

    applySeo({
      title,
      description: copy('description') ?? t('seo.default.description'),
      canonicalUrl: `${BASE_URL}${path}`,
      imageUrl: sharePicture(BASE_URL, { design: designSeoCopy(route)?.designId, page: route.name, lang: locale.value }),
      type: 'website',
      locale: locale.value,
      noindex: mode === 'private',
      alternates: isPublic ? alternatesFor(path) : [],
      structuredData: isPublic ? breadcrumbFor(ownTitle || SITE_NAME) : null,
    });
  }

  /** Home, the occasion's catalogue for one of its pages or designs, and the page. */
  function breadcrumbFor(name) {
    const root = `${BASE_URL}/${locale.value}`;
    const steps = [{ name: hasKey('header.menu.home') ? t('header.menu.home') : SITE_NAME, url: root }];
    const design = designSeoCopy(route)?.designId;
    if (design || route.name === 'designsCategory') {
      const category = DESIGN_PRESETS[design]?.category || 'WEDDING';
      if (!design) steps.push({ name: hasKey('designs.title') ? t('designs.title') : name, url: `${root}/designs` });
      else if (hasCategoryPage(category) && hasKey(`seo.designsCategory.${category}.title`)) steps.push({ name: t(`seo.designsCategory.${category}.title`), url: `${root}/designs/${categorySlug(category)}` });
    }
    if (route.name !== 'home') steps.push({ name, url: `${BASE_URL}${route.path}` });
    return breadcrumbList(steps);
  }

  // The site's texts follow a guest page's own a little later: then a design
  // gets its name in the page's language.
  const nameKnown = () => te(designNameKey(route.params?.design));
  watch([() => route.fullPath, locale, nameKnown], update, { immediate: true });
}

/** One address per language, plus the Macedonian one as x-default. */
function alternatesFor(path) {
  const rest = path.replace(LANG_PREFIX, '');
  return [
    ...LANGS.map((lang) => ({ locale: lang, url: `${BASE_URL}/${lang}${rest}` })),
    { locale: 'x-default', url: `${BASE_URL}/${DEFAULT_LANG}${rest}` },
  ];
}
