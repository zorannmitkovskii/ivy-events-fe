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
