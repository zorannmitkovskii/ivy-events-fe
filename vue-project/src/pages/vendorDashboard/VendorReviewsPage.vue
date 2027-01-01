<template>
  <div>
    <PageHead :title="t('reviews.vendor.title')" :subtitle="t('reviews.vendor.subtitle')" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!items && !error" class="muted">{{ t('common.loading') }}</p>
    <button v-if="!items && error" type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>
    <p v-if="items && !items.length" class="card muted">{{ t('reviews.vendor.none') }}</p>
    <p v-if="onPage.length" class="muted" data-testid="review-average">{{ t('reviews.vendor.average', { average, n: onPage.length }) }}</p>

    <ul v-if="items?.length" class="list">
      <li v-for="one in items" :key="one.id" class="card" data-testid="vendor-review">
        <p class="head">
          <ReviewStars :rating="one.rating" />
          <b>{{ one.authorName || t('vendorProfile.anonymous') }}</b>
          <span class="pill slate">{{ t(`reviews.vendor.state.${stateOf(one)}`) }}</span>
          <small class="muted">{{ dayText(one.createdAt, locale) }}</small>
        </p>
        <p v-if="one.comment" class="words">{{ one.comment }}</p>
        <form v-if="answering === one.id" @submit.prevent="answer(one)">
          <label>{{ t('reviews.answer') }}<textarea v-model="text" rows="3" maxlength="1000"></textarea></label>
          <small class="muted">{{ t(one.shown ? 'reviews.vendor.answerPublic' : 'reviews.vendor.answerPrivate') }}</small>
          <div class="tools">
            <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">{{ t('reviews.save') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" @click="answering = ''">{{ t('common.cancel') }}</button>
          </div>
        </form>
        <template v-else>
          <p v-if="one.vendorResponse" class="answer words"><b>{{ t('reviews.answer') }}:</b> {{ one.vendorResponse }}</p>
          <div class="tools">
            <button type="button" class="btn btn-ghost btn-sm" data-testid="review-answer" @click="start(one)">{{ t(one.vendorResponse ? 'reviews.change' : 'reviews.vendor.reply') }}</button>
            <span v-if="reported.has(one.id)" role="status" class="muted">{{ t('reviews.report.sent') }}</span>
            <button v-else-if="one.status !== 'HIDDEN'" type="button" class="btn btn-ghost btn-sm" @click="reporting = one.id">{{ t('vendorProfile.report') }}</button>
          </div>
        </template>
      </li>
    </ul>
    <ReviewReport :review-id="reporting" @close="reporting = ''" @sent="sent" />
  </div>
</template>

<script setup>
/** What clients said after their jobs, the private too; a vendor answers and objects, and removes nothing (VD-71). */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import ReviewStars from '@/components/deals/ReviewStars.vue'
import ReviewReport from '@/components/vendor/ReviewReport.vue'
import { dayText } from '@/composables/useAdminNames'
import { vendorReviewService } from '@/services/vendorDirectory.service'
import { getErrorMessage } from '@/services/apiError'

const { t, locale } = useI18n()
const items = ref(null)
const error = ref('')
const busy = ref(false)
const answering = ref('')
const text = ref('')
const reporting = ref('')
const reported = reactive(new Set())

const stateOf = (one) => (one.status === 'HIDDEN' ? 'HIDDEN' : one.status === 'UNDER_REVIEW' ? 'CHECKED' : one.shown ? 'PUBLIC' : 'PRIVATE')
const onPage = computed(() => (items.value ?? []).filter((one) => stateOf(one) === 'PUBLIC'))
const average = computed(() => (Math.round(onPage.value.reduce((sum, one) => sum + one.rating, 0) / onPage.value.length * 10) / 10).toLocaleString(locale.value))

onMounted(load)

async function load() {
  error.value = ''
  try {
    items.value = (await vendorReviewService.mine())?.data ?? []
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

function start(one) {
  text.value = one.vendorResponse ?? ''
  answering.value = one.id
}

async function answer(one) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    Object.assign(one, (await vendorReviewService.respond(one.id, text.value.trim()))?.data)
    answering.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function sent(id) {
  reported.add(id)
  reporting.value = ''
}
</script>

<style scoped>
.list { display: grid; gap: 12px; list-style: none; margin: 12px 0 0; padding: 0; }
.card { padding: 16px; }
.head { align-items: center; display: flex; flex-wrap: wrap; gap: 6px 10px; margin: 0 0 8px; }
.words { margin: 0 0 10px; overflow-wrap: anywhere; white-space: pre-line; }
.answer { border-left: 3px solid var(--line); padding-left: 10px; }
.tools { align-items: center; display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.list label { display: grid; gap: 4px; }
.list textarea { background: var(--card); border: 1px solid var(--line); border-radius: 8px; box-sizing: border-box; color: inherit; font: inherit; padding: 9px 10px; width: 100%; }
.muted { color: var(--muted); }
.error { color: var(--danger, #b3261e); }
</style>
