import SpaceFields from '@/components/vendor/resources/SpaceFields.vue'
import StockFields from '@/components/vendor/resources/StockFields.vue'

/** What a vendor may have, in the order it is listed, with the form for what only that kind has. */
export const RESOURCE_KINDS = [
  { kind: 'TEAM' },
  { kind: 'PERSON' },
  { kind: 'SPACE', fields: SpaceFields, blank: () => ({ minGuests: null, maxGuests: null, layouts: [], shifts: [], prep: null }), key: 'space' },
  { kind: 'EQUIPMENT', fields: StockFields, blank: () => ({ total: null, outOfUse: 0 }), key: 'stock' },
]
