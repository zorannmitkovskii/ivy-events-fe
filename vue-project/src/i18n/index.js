import { createI18n } from "vue-i18n";
import { guestLoaders, loaders, preloaded, siteLoaders } from "@/i18n/messages";

export const SUPPORTED_LOCALES = ["mk", "en", "sq"];

/** Missing keys fall back to Macedonian, the language every text is written in first. */
const FALLBACK_LOCALE = "mk";

const isSupported = (code) => SUPPORTED_LOCALES.includes(code);

function detectLocale() {
  try {
    const saved = localStorage.getItem("lang");
    if (saved && isSupported(saved)) return saved;
  } catch (_) {}

  const nav =
    typeof navigator !== "undefined" && navigator.language
      ? navigator.language
      : "mk";

  const short = nav.split("-")[0];
  return isSupported(short) ? short : "mk";
}

/**
 * The language of the address (`/:lang(mk|en|sq)/...`), else the saved or the
 * browser's one. Used before the router exists, to know which file to fetch
 * before the first paint.
 */
export function initialLocale() {
  try {
    const first = window.location.pathname.split("/")[1];
    if (isSupported(first)) return first;
  } catch (_) {}
  return detectLocale();
}

const MK_PLURAL = new Intl.PluralRules("mk");

/** "21 дизајн" but "11 дизајни" and "111 дизајни": the last digits decide, not only 1. */
export function macedonianPlural(count, forms) {
  return forms === 2 ? Number(MK_PLURAL.select(count) !== "one") : Math.min(count, forms - 1);
}

/**
 * A text that is not there. While only a part of the language is (a guest's, a
 * public page's) the whole file is fetched at once, and the text appears with it.
 */
function askForTheRest(code, key) {
  if (import.meta.env.DEV) console.warn(`[intlify] Not found '${key}' key in '${code}' locale messages.`);
  if (code === i18n.global.locale.value && !loaded.has(code)) loadLocaleMessages(code).catch(() => {});
}

const i18n = createI18n({
  legacy: false, // ✅ REQUIRED for useI18n()
  locale: detectLocale(),
  // The fallback's messages are NOT fetched (that would be a second language
  // file for every visitor). The three files carry the same keys, which
  // i18n-locale-parity.test.js holds them to; the fallback matters only where
  // Macedonian happens to be loaded already.
  fallbackLocale: FALLBACK_LOCALE,
  messages: preloaded || {},
  pluralRules: { mk: macedonianPlural },
  missing: askForTheRest,
});

const loaded = new Set(preloaded ? Object.keys(preloaded) : []);
const loading = new Map();

export function isLocaleLoaded(code) {
  return loaded.has(code);
}

/**
 * Fetches one language's messages (once) and hands them to vue-i18n.
 * Resolves to true when the language is ready to be switched to.
 */
export function loadLocaleMessages(code) {
  if (!isSupported(code)) return Promise.resolve(false);
  if (loaded.has(code)) return Promise.resolve(true);
  if (loading.has(code)) return loading.get(code);

  const job = loaders[code]()
    .then((mod) => {
      i18n.global.setLocaleMessage(code, mod.default || mod);
      loaded.add(code);
      return true;
    })
    .finally(() => loading.delete(code));

  loading.set(code, job);
  return job;
}

const partReady = new Map();

/**
 * The texts of an invitation alone, for a guest: a tenth of the language file.
 * The whole file follows when the page is quiet, and whenever another page
 * asks for the language (`setLocale` without `guest` or `site`).
 */
export const loadGuestMessages = (code) => loadPart("guest", guestLoaders, code);

/** The same for a public page: without the texts of the panels (WEB-02). */
export const loadSiteMessages = (code) => loadPart("site", siteLoaders, code);

function loadPart(part, from, code) {
  if (!isSupported(code)) return Promise.resolve(false);
  if (loaded.has(code)) return Promise.resolve(true);
  const key = `${part}:${code}`;
  if (!partReady.has(key)) {
    partReady.set(key, from[code]()
      .then((mod) => {
        // Beside the other part, if the visitor already has it.
        if (!loaded.has(code)) i18n.global.mergeLocaleMessage(code, mod.default || mod);
        return true;
      })
      .catch(() => {
        partReady.delete(key);
        return loadLocaleMessages(code);
      }));
  }
  return partReady.get(key);
}

function applyLocale(newLocale) {
  i18n.global.locale.value = newLocale;

  // The document has to say which language it is in (IVY-1204). `index.html`
  // hardcodes `mk`, so before this the English site told every screen reader
  // and every crawler that it was Macedonian — and a reader with a Macedonian
  // voice pronounced English text with it.
  if (typeof document !== "undefined") {
    document.documentElement.lang = newLocale;
  }

  try {
    localStorage.setItem("lang", newLocale);
  } catch (_) {}
}

/**
 * Switches the language. The switch happens only once the messages are there,
 * so the screen never shows raw keys: until then it stays in the language it
 * was in. Synchronous when the language is already loaded; always returns a
 * promise the router can wait on.
 */
export function setLocale(newLocale, { guest = false, site = false } = {}) {
  if (!isSupported(newLocale)) {
    console.warn(`[i18n] Unsupported locale: ${newLocale}`);
    return Promise.resolve(false);
  }

  if (loaded.has(newLocale)) {
    applyLocale(newLocale);
    return Promise.resolve(true);
  }

  return (guest ? loadGuestMessages : site ? loadSiteMessages : loadLocaleMessages)(newLocale)
    .then(() => {
      applyLocale(newLocale);
      return true;
    })
    .catch((err) => {
      // Offline, or a deploy removed the chunk: keep the language on screen.
      console.warn(`[i18n] Could not load locale ${newLocale}`, err);
      return false;
    });
}

// Optional helper if you ever want direct usage (not required)
export function t(key, params) {
  return i18n.global.t(key, params);
}

export default i18n;
