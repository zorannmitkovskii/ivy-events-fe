/** Where a request came from. The last three the vendor wrote down themselves (VD-33). */
export const HAND_SOURCES = ['PHONE', 'REFERRAL', 'OTHER']
export const INQUIRY_SOURCES = ['MICROSITE', 'DIRECTORY', 'IVY', ...HAND_SOURCES]
export const isByHand = (inquiry) => HAND_SOURCES.includes(inquiry?.source)
