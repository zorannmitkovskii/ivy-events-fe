import { createApp } from 'vue'
import App from './App.vue'
import router, { SHOWS_NO_DESIGN, SITE_PAGES } from './router/router.js'
import { designSeoCopy } from '@/utils/designSeo'
import i18n, { initialLocale, loadGuestMessages, loadLocaleMessages, loadSiteMessages, setLocale } from '@/i18n'
import { loadAllLooks, loadLook } from '@/animated/designs.js'
import { isGuestPage, isInvitationView } from '@/utils/invitationPageKey'
import { isVideoVisit } from '@/utils/videoVisit'
import { resolveVendorHost } from '@/services/vendorHost'
import { installChunkReload, partDidNotLoad } from '@/utils/chunkReload'
import './services/auth.service'
import './services/events.service'
import { registerServiceWorkerWhenSignedIn, showUpdatePrompt } from '@/services/pwa'
import { isAuthenticated } from '@/services/auth.service'
import { installSiteAnalytics, trackClientError } from '@/composables/useSiteAnalytics'
import { installLocaleDateFallback } from '@/utils/localeDate'

// Chrome has no Intl data for mk / sq: without this every date reads in English.
installLocaleDateFallback()

import './assets/styles/colors.css'
import './assets/styles/styles.css'
import './assets/styles/accordion.css'
import './assets/styles/base.css'
import './assets/styles/buttons.css'
import './assets/styles/cards.css'
import './assets/styles/footer.css'
import './assets/styles/navbar.css'
import './assets/styles/sections.css'
import './assets/styles/utilities.css'
import './assets/styles/variables.css'
import './assets/styles/logo.css'
import './assets/styles/fonts.css'
import './assets/styles/components/index.css'
import './assets/styles/dashboard.css'
import "bootstrap-icons/font/bootstrap-icons.css";

/*
  The 2026 redesign, loaded last so it wins over the sheets above without
  needing !important to do it.

  - tokens: the palette, the type and the dark theme, re-pointing the names the
    rest of the app already reads so untouched screens re-skin on their own.
    Also carries the reset that used to come from Bootstrap Reboot.
  - site:   the design proper, scoped to `.ivy-site` and `.ivy-dash`. Scoped
    deliberately — its class names (.btn, .card, .link, .row, .title) collide
    head-on with the app's own, and unscoped they would restyle everything.
  - dash:   what the dashboard adds on top, scoped to `.ivy-dash`.
  - auth:   the sign-in split, scoped to `.ivy-site .authpage`. Its own file
    because the mockup has no login screen — it is written in the design's
    language rather than ported from it.
  - bridge: native controls and the leftovers on pages the design does not draw.

  Bootstrap's stylesheet and bundle are deliberately not imported: nothing in
  `src` uses a Bootstrap layout class or a `data-bs-*` hook, and its .btn/.card
  /.row defaults fought the design for every one of those names. The icon font
  stays — 24 components use it.
*/
import './assets/styles/ivy/tokens.css'
import './assets/styles/ivy/site.css'
import './assets/styles/ivy/dash.css'
import './assets/styles/ivy/auth.css'
import './assets/styles/ivy/bridge.css'

async function bootstrap() {
  // A tab left open across a deploy asks for chunks that no longer exist
  // (IVA-16.2). Installed first, so it also covers the language file below.
  installChunkReload(router);

  // Only the language on screen is downloaded (IVA-16.1), and it has to be
  // there before the first paint or the page would flash raw keys. The address
  // says which one (/mk/..., /en/..., /sq/...). A failed download must not stop
  // the app: the router asks again on its first navigation.
  const lang = initialLocale();
  // Known before the router is: which page is being opened. Its code comes with
  // the language, not after it, and a guest's invitation takes only its own part
  // of the texts and of the design catalogue.
  const opened = router.resolve(window.location.pathname + window.location.search);
  const viewed = isGuestPage(opened, { onOwnAddress: resolveVendorHost().viaHost });
  const guest = viewed && !isAuthenticated();
  const site = !viewed && SITE_PAGES.has(opened.name) && !isAuthenticated();
  const ahead = (part) => part.catch(() => {}); // asked again, and reported, where it is used
  if (viewed) {
    ahead(opened.name === 'stdGuest' ? import('@/pages/save-the-date/GuestSaveTheDatePage.vue')
      : import('@/pages/invitations/wedding/UnifiedWeddingInvitation.vue'));
    ahead(loadLook(opened.params.design));
  } else {
    if (!SHOWS_NO_DESIGN.has(opened.name)) ahead(loadAllLooks());
    // A page of its own chunk is a function until it is asked for.
    for (const { components } of opened.matched) if (typeof components?.default === 'function') ahead(components.default());
  }
  try {
    await (guest ? loadGuestMessages : site ? loadSiteMessages : loadLocaleMessages)(lang);
    await setLocale(lang, { guest, site });
  } catch (err) {
    console.warn('[i18n] initial language failed to load', err);
  }

  const app = createApp(App);
  app.use(router);
  app.use(i18n);
  // A component that throws is an error a visitor saw. Counted for the traffic
  // dashboard (only with consent), and still logged as Vue would have.
  app.config.errorHandler = (err) => {
    trackClientError(err);
    console.error(err);
    // An invitation with a part missing is not an invitation (ST-01). Elsewhere, and in the editor, the page stays.
    if (isInvitationView(router.currentRoute.value)) partDidNotLoad(err);
  };
  app.mount('#app');

  // The rest of the texts, once the guest has the invitation: nothing on it
  // waits for them, and the next page opens without a wait.
  // A design's demo is a search result, and its name in the page's language is
  // among them: they come soon after the first paint.
  const demo = !!designSeoCopy(opened)?.designId;
  if (SHOWS_NO_DESIGN.has(opened.name)) setTimeout(() => ahead(loadAllLooks()), 3000);
  if (guest) setTimeout(() => ahead(loadLocaleMessages(lang)), demo ? 1500 : 12000);
  if (site) setTimeout(() => ahead(loadLocaleMessages(lang)), 8000);

  // Site traffic (IVY-906). After mount so a counter never delays first paint,
  // and with the router so a view is one route rather than one full page load.
  // Records nothing until the visitor accepts in the consent banner.
  if (!isVideoVisit(opened)) installSiteAnalytics(router);

  // Offline check-in (IVY-602). After mount, not before: a service worker is
  // not worth delaying first paint for, and a registration that fails must not
  // stop the app loading. Only for somebody signed in (IVA-16.3): a guest
  // reading an invitation must not download the app's whole precache list.
  registerServiceWorkerWhenSignedIn(router, isAuthenticated, {
    // Offered, not forced, and above all not silent. This used to only write to
    // the console, on the belief that the new build would load "next time the
    // tab is opened fresh" — a waiting worker in fact activates only once every
    // tab of the origin is gone, and a refresh does not release control. So a
    // shipped change could stay invisible through any number of reloads, which
    // is exactly how it behaved.
    onUpdateAvailable: (applyUpdate) => showUpdatePrompt(applyUpdate),
  });
}

bootstrap();
