<template>
  <div>
    <p v-if="!items && !error" class="state">{{ t('directory.loading') }}</p>
    <p v-else-if="items && !items.length" class="state">{{ t('reviews.admin.none') }}</p>
    <ul class="reported">
      <li v-for="{ review, vendorName, reasons } in items ?? []" :key="review.id" data-testid="reported-review">
        <h2>{{ vendorName }}</h2>
        <p><ReviewStars :rating="review.rating" /> {{ review.authorName || t('vendorProfile.anonymous') }}<template v-if="!review.shown"> · {{ t('reviews.vendor.state.PRIVATE') }}</template></p>
        <p v-if="review.comment" class="words">{{ review.comment }}</p>
        <p v-if="review.vendorResponse" class="words"><b>{{ t('reviews.answer') }}:</b> {{ review.vendorResponse }}</p>
        <p><b>{{ t('reviews.admin.why', { n: review.reportCount }) }}</b></p>
        <ul><li v-for="(reason, n) in reasons" :key="n">{{ reason }}</li></ul>
        <label class="note"><span>{{ t('vendorQueue.reason') }}</span><textarea v-model.trim="notes[review.id]" rows="2" maxlength="300"></textarea></label>
        <div class="tools">
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="decide(review, 'PUBLISHED')">{{ t('reviews.admin.keep') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy || !notes[review.id]" @click="decide(review, 'HIDDEN')">{{ t('reviews.admin.hide') }}</button>
        </div>
      </li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** Reviews somebody objected to; hiding one takes it out of the vendor's average (VD-71). */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ReviewStars from '@/components/deals/ReviewStars.vue'
import { vendorReviewService } from '@/services/vendorDirectory.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const items = ref(null)
const notes = reactive({})
const busy = ref(false)
const error = ref('')

onMounted(load)

async function load() {
  try {
    items.value = (await vendorReviewService.reported())?.data ?? []
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function decide(review, decision) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await vendorReviewService.moderate(review.id, decision, notes[review.id] || null)
    await load()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.reported { display: grid; gap: 14px; list-style: none; padding: 0; }
.reported > li { border: 1px solid var(--line, #e6e2d8); border-radius: 12px; padding: 16px; }
.reported h2 { font-size: 17px; margin: 0 0 6px; }
.words { overflow-wrap: anywhere; white-space: pre-line; }
.note { display: grid; gap: 4px; }
.note textarea { background: var(--card, #fff); border: 1px solid var(--line, #d9d4c7); border-radius: 8px; box-sizing: border-box; color: inherit; font: inherit; padding: 8px 10px; width: 100%; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.error { color: #b3261e; }
</style>
