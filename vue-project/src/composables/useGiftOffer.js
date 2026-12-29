import { computed, ref } from 'vue'
import { giftsService } from '@/services/gifts.service'

/**
 * What can be given and whether it is on sale, asked once per visit: the
 * footer is on every page. No answer means "not on sale", so a link to a page
 * that sells nothing is never shown.
 */
const offer = ref(null)
let asking = null

export function useGiftOffer() {
  function load() {
    asking ??= giftsService.offer()
      .then((answer) => { offer.value = answer && Array.isArray(answer.packages) ? answer : null })
      .catch(() => { asking = null })
    return asking
  }

  const canBuy = computed(() => Boolean(offer.value?.canBuy && offer.value.packages.length))
  return { offer, canBuy, load }
}

/** For tests, and after signing in or out. */
export function forgetGiftOffer() {
  offer.value = null
  asking = null
}
