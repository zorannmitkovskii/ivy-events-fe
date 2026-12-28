import { reactive } from 'vue'
import { packageService } from '@/services/package.service'
import { DEFAULT_CURRENCY, formatMoney } from '@/utils/agencyFormat'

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

export const amountOf = (pkg) => Number(pkg?.currentPrice ?? pkg?.price)

/** The cheapest package of a category; for a premium design the cheapest that has it.
    A gallery sold on its own is not the price of an invitation. */
export function cheapestPackage(category, { premium = false } = {}) {
  return packagesOf(category)
    .filter((pkg) => amountOf(pkg) > 0 && (category === 'GALLERY' || !String(pkg.packageType).startsWith('GALLERY')) && !(premium && pkg.packageType === 'INV_BASIC'))
    .reduce((best, pkg) => (!best || amountOf(pkg) < amountOf(best) ? pkg : best), null)
}

export const priceText = (pkg, locale) => (pkg ? formatMoney(amountOf(pkg), pkg.currency || DEFAULT_CURRENCY, locale) : '')

/** The oldest packages carry only a code for a name ("BASIC"), written as one. */
export function packageName(pkg, locale) {
  const name = pkg?.nameI18n?.[locale] || pkg?.nameI18n?.en || pkg?.name || ''
  return /^[A-Z]{2,}$/.test(name) ? name[0] + name.slice(1).toLowerCase() : name
}

/** For tests: nothing read yet. */
export function forgetPackages() {
  Object.keys(lists).forEach((key) => delete lists[key])
  Object.keys(inFlight).forEach((key) => delete inFlight[key])
}
