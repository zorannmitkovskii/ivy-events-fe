const FAMILIES = [
  ['INV_BASIC', 'INV_PRO', 'INV_PREMIUM'],
  ['GALLERY_BASIC', 'GALLERY_PREMIUM'],
]

/** Whether a package held is `type` or a higher one of its family (`PaymentEventPolicy.covers`). */
export function coversPackage(held, type) {
  if (held === type) return true
  const family = FAMILIES.find((types) => types.includes(type)) || []
  return family.indexOf(held) > family.indexOf(type)
}

/**
 * What an upgrade takes off a package's price, as the server charges it
 * (`PaymentPricing.quote`): the event's paid package of the same family, once —
 * from the highest one when the cart holds two of a family.
 *
 * @param {Record<string, number>} credits `upgradeCredits` of the event, by the package wanted
 * @param {string} type the package
 * @param {string[]} [inCart] the packages paid for together with it
 */
export function upgradeCredit(credits, type, inCart = []) {
  const family = FAMILIES.find((types) => types.includes(type)) || []
  const higher = family.slice(family.indexOf(type) + 1)
  if (higher.some((other) => inCart.includes(other))) return 0
  return Number(credits?.[type]) || 0
}
