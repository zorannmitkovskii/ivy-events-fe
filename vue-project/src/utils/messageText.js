/** The places such as {client} in a text, and the text with something in them (AG-116). */
const PLACE = /\{([a-z_]{1,40})\}/g

export function placesIn(text) {
  return [...new Set([...String(text ?? '').matchAll(PLACE)].map((found) => found[1]))]
}

/** A place with nothing for it stays, so it is seen. */
export function filled(text, values = {}) {
  return String(text ?? '').replace(PLACE, (place, name) => values[name] || place)
}
