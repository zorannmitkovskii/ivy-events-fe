import { reactive } from 'vue'
import { packageService } from '@/services/package.service'
import { cheapestOf } from '@/utils/packagePrice'

export { amountOf, packageName, priceText } from '@/utils/packagePrice'

/**
 * The packages of each event category, read once per visit and shared: the
 * home page, the catalogue and the price list all say what publishing costs.
 * The server's answer only; a price that could not be read is not shown.
 */
const lists = reactive({})
const inFlight = {}

export function loadPackages(category) {
  if (!category || lists[category]) return Promise.resolve(lists[category] || [])
  inFlight[category] ||= packageService.listByCategory(category)
    .then((res) => {
      const list = Array.isArray(res) ? res : res?.data
      if (!Array.isArray(list)) throw new Error('no package list')
      lists[category] = list
      return list
    })
    .finally(() => { delete inFlight[category] })
  return inFlight[category]
}

/** The packages already read, or an empty list. */
export const packagesOf = (category) => lists[category] || []

/** The cheapest package of a category; for a premium design the cheapest that has it.
    A gallery sold on its own is not the price of an invitation. */
export const cheapestPackage = (category, options) => cheapestOf(packagesOf(category), category, options)

/** For tests: nothing read yet. */
export function forgetPackages() {
  Object.keys(lists).forEach((key) => delete lists[key])
  Object.keys(inFlight).forEach((key) => delete inFlight[key])
}
