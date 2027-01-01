/**
 * The synchronous twin of `messages.js`, used only by vitest (aliased in
 * vite.config.js). Never imported by the app: it would put all three
 * languages back into the main bundle.
 */
import mk from "./locales/mk.json";
import en from "./locales/en.json";
import sq from "./locales/sq.json";

export const preloaded = { mk, en, sq };

export const loaders = {
  mk: () => Promise.resolve({ default: mk }),
  en: () => Promise.resolve({ default: en }),
  sq: () => Promise.resolve({ default: sq }),
};

export const guestLoaders = loaders;
export const siteLoaders = loaders;
