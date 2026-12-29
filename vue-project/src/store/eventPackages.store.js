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
 * <p>`packages` is undefined until it is read and null when it could not be.
 */
export const eventPackages = reactive({ eventId: '', packages: undefined, hasGallery: undefined })

export function setEventPackages(eventId, packages, hasGallery) {
  eventPackages.eventId = eventId || ''
  eventPackages.packages = packages
  eventPackages.hasGallery = hasGallery
}

export async function loadEventPackages(eventId) {
  // Without an event there is nothing bought.
  if (!eventId || eventId === 'demo') return setEventPackages(eventId, [])
  if (eventPackages.eventId !== eventId) setEventPackages(eventId, undefined)
  let packages = null
  let hasGallery
  try {
    const res = await addOnsService.forEvent(eventId)
    const has = res?.data ?? res
    packages = has?.packages ?? null
    hasGallery = has?.hasGallery
  } catch {
    // Unknown; what was read before stays.
  }
  // Another event may have been selected in the meantime.
  if (eventPackages.eventId === eventId && (packages || !eventPackages.packages)) {
    eventPackages.packages = packages
    eventPackages.hasGallery = hasGallery
  }
}

const isGalleryPackage = (type) => type.startsWith('GALLERY_')

/** Not known counts as yes: the gallery itself then says what the server answers. */
export function eventHasGallery() {
  if (typeof eventPackages.hasGallery === 'boolean') return eventPackages.hasGallery
  return eventPackages.packages === null || !!eventPackages.packages?.some(isGalleryPackage)
}
