import { categoryOfSlug, categorySlug, hasCategoryPage } from '@/utils/designSeo'
import { internalRedirect } from '@/utils/internalRedirect'

/**
 * A package picked on the price list, as it is written in an address (NEW-01):
 * `?product=gallery&plan=premium`. Never its price: that is read from the
 * server by whoever opens the address.
 */
const planOf = (packageType) => String(packageType).split('_').pop().toLowerCase()

export const packageQuery = (packageType, category) => ({ product: categorySlug(category), plan: planOf(packageType) })

/**
 * The package an address names: null when it names none, `{}` when what it says
 * was never a package. Whether that package is still sold only the catalogue knows.
 */
export function packageInAddress({ product, plan } = {}) {
  if (!product && !plan) return null
  const category = categoryOfSlug(product)
  const known = category === 'GALLERY' || hasCategoryPage(category)
  if (!known || !/^[a-z]+$/.test(String(plan))) return {}
  return { packageType: `${category === 'GALLERY' ? 'GALLERY' : 'INV'}_${String(plan).toUpperCase()}`, category }
}

/** What may stay in the sign-up address when the kind of account is changed: where the visit came from and where it goes on. */
const KEPT = /^(utm_[a-z]+|fbclid|igsh|igshid|ttclid|gclid)$/

/** @param business `agency`, `vendor`, or '' for a personal account */
export function signupQuery(query, business) {
  const kept = Object.fromEntries(Object.entries(query).filter(([name]) => KEPT.test(name)))
  return { ...kept, ...internalRedirect(query), ...(business ? { type: business } : {}) }
}
