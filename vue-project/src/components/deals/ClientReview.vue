<template>
  <section v-if="word && (word.open || word.mine)" class="review-box" data-testid="client-review">
    <h3>{{ t('reviews.title') }}</h3>
    <div v-if="word.mine && !editing">
      <p><ReviewStars :rating="word.mine.rating" /></p>
      <p v-if="word.mine.comment" class="words">{{ word.mine.comment }}</p>
      <p class="muted" data-testid="review-standing">{{ standing }}</p>
      <p v-if="word.mine.vendorResponse" class="words"><b>{{ t('reviews.answer') }}:</b> {{ word.mine.vendorResponse }}</p>
      <button type="button" class="btn btn-ghost btn-sm" @click="open">{{ t('reviews.change') }}</button>
    </div>
    <button v-else-if="!editing" type="button" class="btn btn-primary btn-sm" data-testid="review-open" @click="open">{{ t('reviews.write') }}</button>
    <form v-else @submit.prevent="save">
      <fieldset class="rate">
        <legend>{{ t('reviews.rating') }}</legend>
        <label v-for="n in 5" :key="n" :class="{ on: n <= form.rating }">
          <input v-model.number="form.rating" type="radio" :name="`${id}-rating`" :value="n" required />
          <span aria-hidden="true">★</span><span class="sr-only">{{ t('vendorProfile.stars', { n }) }}</span>
        </label>
      </fieldset>
      <label class="box">{{ t('reviews.words') }}<textarea v-model.trim="form.comment" rows="4" maxlength="2000"></textarea></label>
      <p class="muted">{{ t('reviews.privateFirst') }}</p>
      <label class="agree"><input v-model="form.shown" type="checkbox" data-testid="review-shown" /> <span>{{ t('reviews.consent') }}</span></label>
      <label v-if="form.shown" class="box">{{ t('reviews.name') }}<input v-model.trim="form.authorName" type="text" maxlength="120" :placeholder="t('vendorProfile.anonymous')" /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="tools">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !form.rating">{{ t('reviews.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="editing = false">{{ t('common.cancel') }}</button>
      </div>
    </form>
  </section>
</template>

<script setup>
/** What the client says after the job: for the vendor, and in public only with a separate yes (VD-71). */
import { computed, reactive, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ReviewStars from '@/components/deals/ReviewStars.vue'
import { bookingsService } from '@/services/bookings.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ bookingId: { type: String, required: true } })
const { t } = useI18n()
const id = useId()

const word = ref(null)
const editing = ref(false)
const busy = ref(false)
const error = ref('')
const form = reactive({ rating: 0, comment: '', authorName: '', shown: false })

/** Beside the booking: without it the card still stands. */
watch(() => props.bookingId, async (booking) => {
  word.value = null
  editing.value = false
  word.value = (await bookingsService.review?.(booking)?.catch(() => null))?.data ?? null
}, { immediate: true })

const standing = computed(() => {
  const mine = word.value.mine
  if (!mine.shown) return t('reviews.standing.private')
  return t(mine.status === 'PUBLISHED' ? 'reviews.standing.public' : mine.status === 'HIDDEN' ? 'reviews.standing.hidden' : 'reviews.standing.checked')
})

function open() {
  const mine = word.value.mine
  Object.assign(form, { rating: mine?.rating ?? 0, comment: mine?.comment ?? '', authorName: mine?.authorName ?? '', shown: mine?.shown ?? false })
  error.value = ''
  editing.value = true
}

async function save() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    word.value = (await bookingsService.saveReview(props.bookingId, { ...form, comment: form.comment || null, authorName: form.authorName || null }))?.data
    editing.value = false
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.review-box { border-top: 1px solid var(--line, #e6e2d8); margin-top: 12px; padding-top: 12px; }
.review-box h3 { font-size: 15px; margin: 0 0 8px; }
.review-box p { margin: 0 0 8px; }
.words { white-space: pre-line; overflow-wrap: anywhere; }
.muted { color: var(--muted, #6b6b6b); font-size: 13px; }
.rate { border: 0; display: flex; gap: 2px; margin: 0 0 10px; padding: 0; }
.rate legend { font-size: 13px; padding: 0; }
.rate label { color: #b9b3a6; cursor: pointer; font-size: 30px; line-height: 44px; min-width: 40px; text-align: center; position: relative; }
.rate label.on { color: #a77f2f; }
.rate input { inset: 0; opacity: 0; position: absolute; width: 100%; height: 100%; margin: 0; cursor: pointer; }
.rate label:focus-within { outline: 2px solid currentColor; outline-offset: 1px; border-radius: 6px; }
.box { display: grid; font-size: 13px; gap: 4px; margin-bottom: 8px; }
.box textarea, .box input { background: var(--card, #fff); border: 1px solid var(--line, #d9d4c7); border-radius: 8px; color: inherit; font: inherit; font-size: 15px; padding: 9px 10px; width: 100%; box-sizing: border-box; }
.agree { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; margin-bottom: 10px; }
.agree input { margin-top: 3px; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; }
.error { color: #b3261e; }
</style>
