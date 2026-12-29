/** The packages an extra service can be offered with. */
export const CARRIERS = Object.freeze(['INV_BASIC', 'INV_PRO', 'INV_PREMIUM', 'GALLERY_BASIC', 'GALLERY_PREMIUM'])

/** Those of them that take photos from guests, so extra space has something to extend. */
const WITH_GALLERY = CARRIERS.filter((type) => type !== 'INV_BASIC')

/** Whether these packages, bought now, bring a gallery. A wedding's is bought on top of its package. */
export function bringsGallery(packages, category) {
  return packages.some((type) => type.startsWith('GALLERY_')
    || (category !== 'WEDDING' && WITH_GALLERY.includes(type)))
}

/** The packages a service of this kind can be offered with. */
export function carriersFor(kind) {
  return kind === 'STORAGE' ? WITH_GALLERY : CARRIERS
}

/**
 * The services this event can buy now.
 *
 * @param onSale   every service on sale
 * @param packages the event's packages and the ones in the cart: a service can
 *                 be paid together with the package it needs
 * @param owned    what the event already bought
 * @param gallery  whether it has, or is buying, a gallery for extra space to extend
 */
export function offeredAddOns(onSale, packages, owned, gallery = true) {
  return onSale.filter((addOn) => {
    if (!addOn.packages.some((type) => packages.includes(type))) return false
    if (addOn.kind === 'STORAGE' && !gallery) return false
    if (addOn.feature && packages.includes(addOn.feature)) return false
    return addOn.repeatable || !owned.some((bought) => bought.addOnId === addOn.id)
  })
}
