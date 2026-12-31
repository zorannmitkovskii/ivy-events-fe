/** The three guides the blog opens with (R30-07): a page, its picture in `public/guides/<lang>/` and its texts, `blog.guides.<key>`. */
export const GUIDES = [
  { key: 'seating', path: 'raspored-po-masi' },
  { key: 'gallery', path: 'qr-galerija' },
  { key: 'saveTheDate', path: 'save-the-date' },
]

/** Drawn at this size; the page gives the room before the picture arrives. */
export const GUIDE_IMAGE = { width: 720, height: 450 }

/** The two pictures of the seating guide's example, `seating-before` and `seating-after` (e2e/guide-example.spec.js). */
export const EXAMPLE_IMAGE = { width: 668, height: 384 }
