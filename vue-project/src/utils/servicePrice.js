import { formatMoney } from '@/utils/agencyFormat.js'

/**
 * The price of a service, worded the same on the card, the profile and the form (VD-09).
 * By agreement and "not said" are words, never a zero.
 */
export function servicePrice(service, t, locale) {
  if (service.basis === 'AGREEMENT') return t('vendorServices.byAgreement')
  if (service.price == null) return t('vendorServices.onRequest')
  const amount = formatMoney(service.price, service.currency, locale)
  return service.basis === 'FIXED' ? amount : `${amount} ${t(`vendorServices.per.${service.basis}`)}`
}
