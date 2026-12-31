<template>
  <section v-if="view && (view.amounts.length || side === 'vendor')" class="settled" data-testid="booking-amounts">
    <header>
      <b>{{ t('amounts.title') }}</b>
      <button v-if="side === 'vendor' && !form && view.lines.length" type="button" class="deal-btn" data-testid="amounts-edit" @click="edit">{{ t(view.amounts.length ? 'vendorServices.edit' : 'amounts.follow') }}</button>
    </header>
    <p v-if="!form && (view.deliveryAt || view.place) && view.amounts.length">{{ t('amounts.delivery') }}: {{ [view.deliveryAt && momentText(view.deliveryAt, locale), view.place].filter(Boolean).join(' · ') }}</p>
    <AmountList v-if="!form && view.amounts.length" :key="turn" :amounts="view.amounts" :side="side" :busy="busy"
      @ask="(id, what) => run(() => bookingAmountsService.ask(bookingId, id, what))"
      @answer="(id, yes, note) => run(() => bookingAmountsService[yes ? 'accept' : 'decline'](bookingId, id, note))" />
    <form v-if="form" novalidate @submit.prevent="save">
      <p>{{ t('amounts.followHint') }}</p>
      <label v-for="line in view.lines" :key="line.quoteItemId" class="tick"><input v-model="form.lines" type="checkbox" :value="line.quoteItemId" /> {{ line.name }} ({{ line.quantity }} {{ line.unit }})</label>
      <label><span>{{ t('amounts.changeUntil') }}</span><input v-model="form.until" type="datetime-local" data-testid="amounts-until" /></label>
      <label><span>{{ t('amounts.deliveryAt') }}</span><input v-model="form.deliveryAt" type="datetime-local" /></label>
      <div class="settled__actions">
        <button type="button" class="deal-btn" @click="form = null">{{ t('common.cancel') }}</button>
        <button type="submit" class="deal-btn deal-btn--main" :disabled="busy || (form.lines.length > 0 && !form.until)" data-testid="amounts-save">{{ t('common.save') }}</button>
      </div>
    </form>
    <p v-if="error" class="settled__error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** Portions, kilograms and people that are still to be settled on one booking (VD-40). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AmountList from '@/components/deals/AmountList.vue'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { bookingAmountsService } from '@/services/bookingAmounts.service'
import { fromLocalInput, toLocalInput } from '@/utils/localMoment'

const props = defineProps({
  bookingId: { type: String, required: true },
  side: { type: String, required: true },
})

const { t, locale } = useI18n()
const view = ref(null)
const form = ref(null)
const busy = ref(false)
const error = ref('')
/** A new list after every answer, so no half-written question is left open. */
const turn = ref(0)

const take = (response) => {
  const found = response?.data?.data ?? response?.data ?? response
  return Array.isArray(found?.amounts) ? found : null
}

watch(() => props.bookingId, async (id) => {
  view.value = null
  form.value = null
  try {
    const found = take(await bookingAmountsService.of(id))
    if (id === props.bookingId) view.value = found
  } catch {
    // The booking is whole without it.
  }
}, { immediate: true })

function edit() {
  error.value = ''
  form.value = {
    lines: view.value.amounts.map((amount) => amount.quoteItemId),
    until: toLocalInput(view.value.amounts[0]?.changeUntil ?? view.value.suggestedUntil),
    deliveryAt: toLocalInput(view.value.deliveryAt),
  }
}

async function save() {
  const { lines, until, deliveryAt } = form.value
  const done = await run(() => bookingAmountsService.follow(props.bookingId, {
    deliveryAt: fromLocalInput(deliveryAt) || null,
    amounts: lines.map((quoteItemId) => ({ quoteItemId, changeUntil: fromLocalInput(until) })),
  }))
  if (done) form.value = null
}

async function run(action) {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  try {
    view.value = take(await action()) ?? view.value
    turn.value++
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.settled { display: grid; gap: 8px; padding-top: 10px; border-top: 1px solid var(--line, #d9d5ca); font-size: 14px; }
.settled p { margin: 0; }
.settled header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.settled form { display: grid; gap: 10px; }
.settled form > label:not(.tick) { display: grid; gap: 4px; }
.settled form > label:not(.tick) input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 8px; background: var(--card, #fff); color: var(--ink, #142019); font: inherit; }
.settled .tick { display: flex; flex-direction: row; align-items: center; gap: 8px; min-height: 44px; }
.settled__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.settled__error { color: #a4312a; }
</style>
