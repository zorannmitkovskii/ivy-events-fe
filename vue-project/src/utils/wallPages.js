/** Tiles that fit one screen without scrolling; nobody scrolls a projector. */
export const TILES_PER_SCREEN = 8

/** The tiles on screen number `screen`, going round when it runs past the end. */
export function wallScreen(items, screen, size = TILES_PER_SCREEN) {
  if (items.length <= size) return items
  const screens = Math.ceil(items.length / size)
  const start = (screen % screens) * size
  // The last screen is filled from the newest, so it is never half empty.
  return [...items, ...items].slice(start, start + size)
}
