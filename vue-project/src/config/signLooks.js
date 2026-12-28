/**
 * The couple's sign: their initials in one of these looks. Drawn by
 * animated/runtime/znak.js (kept out of here: guests without a sign never
 * download it); the server draws the same one on the card and the preview.
 */
export const SIGN_LOOKS = ['circle', 'wreath', 'seal', 'woven', 'oval', 'letters'];

/** The sign of a saved look (`theme.sign`); '' = the design's own initials. */
export function signOfTheme(theme) {
  return SIGN_LOOKS.includes(theme?.sign) ? theme.sign : '';
}
