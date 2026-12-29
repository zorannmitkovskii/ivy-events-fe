import { reactive } from 'vue'
import { addOnsService } from '@/services/addOns.service'

/**
 * The packages of the selected event, shared by the menu, the gallery and the
 * packages page. Every event is paid for on its own, so the packages in the
 * user's token, which cover all their events, do not say what this one has.
 *
 * <p>`hasGallery` is the server's answer: the same package brings a gallery to one
 * event and not to another (a wedding buys its gallery on top).
 *
 * <p>`hasPlanning` is false when the event's package is the invitation alone, so the
 * tables, guest import, budget and tasks cannot be changed; `galleryUsage` is
 * `{ usedBytes, limitBytes }`, or null without a gallery or a limit.
 *
 * <p>`notSold` are the packages whose price for this event is agreed with us.
 *
 * <p>`packages` is undefined until it is read and null when it could not be.
 */
export const eventPackages = reactive({ eventId: '', packages: undefined, hasGallery: undefined, hasPlanning: undefined, galleryUsage: null, notSold: [] })

/** @param has the rest of the server's answer: hasGallery, hasPlanning, galleryUsage, notSold */
export function setEventPackages(eventId, packages, has = {}) {
  Object.assign(eventPackages, {
    eventId: eventId || '', packages, hasGallery: has.hasGallery, hasPlanning: has.hasPlanning, galleryUsage: has.galleryUsage ?? null, notSold: has.notSold ?? [],
  })
}

export async function loadEventPackages(eventId) {
  // Without an event there is nothing bought.
  if (!eventId || eventId === 'demo') return setEventPackages(eventId, [])
  if (eventPackages.eventId !== eventId) setEventPackages(eventId, undefined)
  let packages = null
  let has
  try {
    const res = await addOnsService.forEvent(eventId)
    has = res?.data ?? res
    packages = has?.packages ?? null
  } catch {
    // Unknown; what was read before stays.
  }
  // Another event may have been selected in the meantime.
  if (eventPackages.eventId === eventId && (packages || !eventPackages.packages)) {
    setEventPackages(eventId, packages, has)
  }
}

/** Only a known "no": the server decides, the page explains. */
export const planningLocked = () => eventPackages.hasPlanning === false

const isGalleryPackage = (type) => type.startsWith('GALLERY_')

/** Not known counts as yes: the gallery itself then says what the server answers. */
export function eventHasGallery() {
  if (typeof eventPackages.hasGallery === 'boolean') return eventPackages.hasGallery
  return eventPackages.packages === null || !!eventPackages.packages?.some(isGalleryPackage)
}
