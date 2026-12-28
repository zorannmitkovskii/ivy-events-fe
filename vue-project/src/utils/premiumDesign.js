import { isPremiumDesign } from '@/animated';

/** The packages a premium design comes with. The server decides; this is what the pages say. */
export const PREMIUM_DESIGN_PACKAGES = ['INV_PRO', 'INV_PREMIUM'];

const holdsOne = (packages) => (packages || []).some((type) => PREMIUM_DESIGN_PACKAGES.includes(type));

/** Whether publishing this design takes a higher package than the event has. */
export function needsHigherPackage(designId, packages) {
  return isPremiumDesign(designId) && !holdsOne(packages);
}

/**
 * What a published event pays to be able to take a premium design: the
 * difference, per higher package. Empty when it is not on the basic one.
 *
 * @param {{ packages?: string[], upgradeCredits?: Record<string, number> }} held `addOnsService.forEvent`
 * @param {{ packageType: string, price: number, currentPrice?: number, currency?: string }[]} sold
 */
export function premiumUpgradeOffers(held, sold) {
  if (!held?.packages?.includes('INV_BASIC') || holdsOne(held.packages)) return [];
  return (sold || [])
    .filter((pkg) => PREMIUM_DESIGN_PACKAGES.includes(pkg.packageType))
    .map((pkg) => ({
      type: pkg.packageType,
      amount: (pkg.currentPrice ?? pkg.price) - (Number(held.upgradeCredits?.[pkg.packageType]) || 0),
      currency: pkg.currency || 'MKD',
    }));
}
