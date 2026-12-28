import { computed, ref, toValue } from 'vue'
import { isPremiumDesign } from '@/animated'
import { BEST_DESIGNS } from '@/config/bestDesigns'
import { designSlug } from '@/utils/creationDraft'

/**
 * Ten designs at a time instead of the whole catalogue: the best ones first,
 * the rest behind "show another 10". Which ten is random, but the same for the
 * whole visit, so a design somebody liked is still there when they come back.
 * Each ten has three premium designs, as long as there are any left.
 */
export const DESIGNS_AT_ONCE = 10

/** Where in each ten the premium ones are. */
const PREMIUM_AT = [0, 3, 6]

const KEY = 'ivy.designs'
let memory = null

/** { seed, parts: { [list]: which ten } }, for this visit. */
function visit() {
  if (memory) return memory
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY))
    if (kept?.seed && kept.parts) memory = kept
  } catch { /* no storage, or not ours: a new draw */ }
  memory ||= { seed: Math.random().toString(36).slice(2), parts: {} }
  return memory
}
function keep() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(memory))
  } catch { /* private window: remembered until the page is reloaded */ }
}

/** What this visit's order is drawn from. */
export const visitSeed = () => {
  const { seed } = visit()
  keep()
  return seed
}

/** For tests: the next visit. */
export function forgetDesigns() {
  memory = null
  try { sessionStorage.removeItem(KEY) } catch { /* nothing kept */ }
}

/** A number for a text (FNV-1a), the same every time. */
function hash(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  return (h ^ (h >>> 13)) >>> 0
}

/** The premium designs three to a ten among the others, both in the order given. */
function spreadPremium(designs) {
  const premium = designs.filter((design) => isPremiumDesign(designSlug(design.path)))
  const others = designs.filter((design) => !premium.includes(design))
  if (!premium.length || !others.length) return designs
  const out = []
  while (premium.length && others.length) {
    out.push((PREMIUM_AT.includes(out.length % DESIGNS_AT_ONCE) ? premium : others).shift())
  }
  return [...out, ...premium, ...others]
}

/** All of them in the order of this draw; occasions take turns. */
export function drawOrder(designs, seed) {
  const best = new Set(BEST_DESIGNS)
  const drawn = spreadPremium(designs
    .map((design) => {
      const id = designSlug(design.path)
      return { design, first: best.has(id) ? 0 : 1, at: hash(`${seed}:${id}`) }
    })
    .sort((a, b) => a.first - b.first || a.at - b.at)
    .map((entry) => entry.design))
  const turn = {}
  return drawn
    .map((design) => {
      const occasion = design.eventCategory || ''
      turn[occasion] = (turn[occasion] ?? -1) + 1
      return { design, turn: turn[occasion] }
    })
    .sort((a, b) => a.turn - b.turn)
    .map((entry) => entry.design)
}

/**
 * @param designs the whole list (templates with `path` and `eventCategory`)
 * @param listKey which list this is (occasion and style), each at its own ten
 */
export function useTenDesigns(designs, listKey) {
  const parts = ref({ ...visit().parts })
  // A list that fits whole keeps the order it came in: nothing to draw from.
  const order = computed(() => {
    const list = toValue(designs)
    return list.length > DESIGNS_AT_ONCE ? drawOrder(list, visit().seed) : list
  })
  const count = computed(() => Math.ceil(order.value.length / DESIGNS_AT_ONCE))
  const part = computed(() => {
    const at = parts.value[toValue(listKey)] || 0
    return at < count.value ? at : 0
  })
  const ten = computed(() =>
    order.value.slice(part.value * DESIGNS_AT_ONCE, (part.value + 1) * DESIGNS_AT_ONCE))
  const hasOther = computed(() => count.value > 1)

  /** After the last ten, the first again. */
  function showOther() {
    parts.value = { ...parts.value, [toValue(listKey)]: (part.value + 1) % count.value }
    visit().parts = parts.value
    keep()
  }
  keep()

  return { ten, hasOther, showOther }
}
