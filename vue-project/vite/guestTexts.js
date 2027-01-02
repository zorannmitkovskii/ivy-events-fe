/**
 * The texts a guest's invitation (or a design's demo) can show: whole groups,
 * or single keys as "group.key". Everything else comes with the site's full
 * language file, a little later (src/i18n/index.js). A text missing here would
 * show as its key until then; e2e/invitation-guest-load.spec.js holds the list
 * to what the page asks for.
 */
export const GUEST_TEXTS = [
  'agenda.types', 'animated', 'detailTypes', 'storyTypes', 'common', 'cookieConsent', 'errors', 'eventSite', 'invitation', 'std', 'music', 'ourStory.form',
  'auth.fields', 'auth.tooManyAttempts', 'auth.verifyLater',
  'editSection.layoutCards', 'editSection.layoutCentered', 'editSection.layoutCompact', 'editSection.layoutGrid',
  'editSection.layoutLeftAligned', 'editSection.layoutList', 'editSection.layoutSplit', 'editSection.layoutTimeline',
  'editSection.accentColor', 'editSection.agenda', 'editSection.controls', 'editSection.demoEdit',
  'editSection.details', 'editSection.entry', 'editSection.guestPreview', 'editSection.hero',
  'editSection.ourStory', 'editSection.rsvp', 'editSection.samplePreview', 'editSection.secondaryColor',
  'editSection.sectionStates', 'editSection.textColor',
  'seo.default', 'seo.designDemo', 'seo.weddingInvitation',
]

/**
 * The texts of the public pages people land on (router: SITE_PAGES): less than
 * half of the language file, whose other half is the panels'. Site-texts.test.js
 * follows the pages' own imports and holds the list to what they name.
 */
export const SITE_TEXTS = [
  'a11y', 'about', 'account', 'agency', 'agencyApplication', 'agencyPlanning', 'agenda', 'animated', 'auth', 'blog', 'budget', 'comingSoon', 'common',
  'contact', 'cookieConsent', 'creationSteps', 'designs', 'detailTypes', 'directory', 'errors', 'eventCategories', 'faq', 'faqPageFaqs', 'faqPageFeatures',
  'faqPagePrices', 'footer', 'forAgencies', 'gallery', 'vendorJoin.badPhone', 'gift.band', 'gift.link', 'guestImport', 'guests', 'guestStatus', 'header', 'home', 'homepageFaqs',
  'invitation', 'legal', 'location', 'months', 'music', 'nav', 'offers', 'onboarding.invitations', 'onboarding.eventBasics', 'ourStory', 'packages', 'partnership',
  'priceOverview', 'pricing', 'privacy', 'qrGallery', 'resources', 'saveTheDate', 'seating', 'seatingGuide', 'seo', 'std', 'support', 'tables', 'tags', 'team', 'terms',
  'editSection.celebratedAge', 'editSection.demoEdit',
]

export function pickTexts(all, keys) {
  const picked = {}
  for (const key of keys) {
    const [group, name] = key.split('.')
    if (all[group] === undefined) continue
    if (!name) picked[group] = all[group]
    else if (all[group][name] !== undefined) (picked[group] ??= {})[name] = all[group][name]
  }
  return picked
}
