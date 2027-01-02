let left = null

/** Called by the router: where the page being shown was left, when the reader comes back to it. */
export function notePlaceLeft(place) {
  left = place || null
}

/** Where this page was left, when the reader came back to it with Back or Forward; null otherwise. */
export const placeLeft = () => left
