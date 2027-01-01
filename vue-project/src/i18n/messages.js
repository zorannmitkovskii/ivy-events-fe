/**
 * Where the translations come from (IVA-16.1).
 *
 * One file per language, each its own chunk: a visitor downloads the language
 * they read and not the other two (the three together were 958 KB of JSON
 * inside the main bundle).
 *
 * Unit tests get `messages.eager.js` in place of this file (see the `test.alias`
 * in vite.config.js), so `import i18n from '@/i18n'` still has every language
 * the moment it is imported.
 */
export const preloaded = null;

export const loaders = {
  mk: () => import("./locales/mk.json"),
  en: () => import("./locales/en.json"),
  sq: () => import("./locales/sq.json"),
};

/** Only what an invitation shows (vite/guestTexts.js), for a guest opening one. */
export const guestLoaders = {
  mk: () => import("virtual:guest-texts/mk"),
  en: () => import("virtual:guest-texts/en"),
  sq: () => import("virtual:guest-texts/sq"),
};

/** What the public pages show (vite/guestTexts.js), for a visitor who has not signed in. */
export const siteLoaders = {
  mk: () => import("virtual:site-texts/mk"),
  en: () => import("virtual:site-texts/en"),
  sq: () => import("virtual:site-texts/sq"),
};
