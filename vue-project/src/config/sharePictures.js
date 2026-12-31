import { SHARE_VERSION } from './sharePictures.version.js'

/** The site's own picture, for a page that has none. */
export const DEFAULT_PICTURE = 'og-image.jpg'

/**
 * What a messenger shows for a shared page: the design with its example names,
 * the card with the code for the gallery's page, else the site's picture.
 *
 * Drawn once by scripts/share-pictures.mjs into public/share. The version comes
 * from the pictures themselves, so a changed picture has a new address and a
 * messenger does not go on showing the one it kept.
 */
export function sharePicture(baseUrl, { design, page, lang } = {}) {
  const name = design || (page === 'qrGallery' ? `qr-gallery-${lang}` : '')
  return name ? `${baseUrl}/share/${name}.jpg?v=${SHARE_VERSION}` : `${baseUrl}/${DEFAULT_PICTURE}`
}
