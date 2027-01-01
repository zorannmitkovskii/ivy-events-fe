<template>
  <section v-if="given" class="job-card" aria-labelledby="job-delivery" data-testid="job-delivery">
    <h2 id="job-delivery">{{ t('delivery.handover') }}</h2>
    <p v-if="given.closedAt" class="ok" data-testid="job-closed">{{ t('delivery.closed', { when: momentText(given.closedAt, locale) }) }}</p>
    <form v-if="manages && live" class="by" @submit.prevent="run(() => vendorJobsService.promise(bookingId, by || null))">
      <label>{{ t('delivery.by') }}<input v-model="by" type="date" data-testid="deliver-by" /></label>
      <button v-if="(by || null) !== given.deliverBy" type="submit" class="btn btn-ghost btn-sm" :disabled="busy">{{ t('common.save') }}</button>
    </form>

    <DeliveredVersions :key="turn" :versions="given.versions" :can-answer="manages && live && !given.clientAnswers" :busy="busy" @answer="(id, yes, note) => run(() => vendorJobsService.answeredByHand(bookingId, id, yes, note))" />
    <p v-if="given.versions.length && !given.clientAnswers && manages && live" class="muted">{{ t('delivery.handHint') }}</p>

    <button v-if="live && !writing" type="button" class="btn btn-primary btn-sm start" data-testid="deliver-open" @click="start">{{ t(given.versions.length ? 'delivery.another' : 'delivery.send') }}</button>
    <form v-if="live && writing" class="fields" @submit.prevent="send">
      <div class="kinds" role="radiogroup" :aria-label="t('delivery.how')">
        <label v-for="kind in ['LINK', 'RECORD']" :key="kind"><input v-model="form.kind" type="radio" name="delivery-kind" :value="kind" :data-testid="`deliver-${kind}`" /> {{ t(`delivery.kind.${kind}`) }}</label>
      </div>
      <template v-if="form.kind === 'LINK'">
        <label>{{ t('delivery.link') }}<input v-model.trim="form.url" type="url" maxlength="1000" pattern="https://.+" placeholder="https://" required data-testid="deliver-url" /></label>
        <label>{{ t('delivery.expires') }}<input v-model="form.expiresAt" type="datetime-local" data-testid="deliver-expires" /></label>
      </template>
      <label>{{ t(form.kind === 'LINK' ? 'delivery.note' : 'delivery.done') }}<textarea v-model.trim="form.note" rows="3" maxlength="1000" :required="form.kind === 'RECORD'" data-testid="deliver-note"></textarea></label>
      <div class="tools">
        <button type="button" class="btn btn-ghost btn-sm" @click="writing = false">{{ t('common.cancel') }}</button>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy" data-testid="deliver-send">{{ t('delivery.send') }}</button>
      </div>
    </form>

    <p v-for="money in given.owed ?? []" :key="money.currency" class="changed" data-testid="job-owed">{{ t('delivery.owed', { amount: formatMoney(money.amount, money.currency, locale) }) }}</p>
    <template v-if="manages && open && started">
      <button v-if="!given.closedAt" type="button" class="btn btn-ghost btn-sm start" :disabled="busy" data-testid="job-close" @click="close">{{ t('delivery.close') }}</button>
      <button v-else type="button" class="btn btn-ghost btn-sm start" :disabled="busy" data-testid="job-reopen" @click="run(() => vendorJobsService.reopen(bookingId))">{{ t('delivery.reopen') }}</button>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** Handing the work over and closing it; money is only shown here, never settled (VD-56). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DeliveredVersions from '@/components/deals/DeliveredVersions.vue'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { vendorJobsService } from '@/services/vendorJobs.service'
import { formatMoney } from '@/utils/agencyFormat'
import { fromLocalInput } from '@/utils/localMoment'

const props = defineProps({
  bookingId: { type: String, required: true },
  manages: { type: Boolean, default: false },
  open: { type: Boolean, default: true },
  startsAt: { type: String, required: true },
})
/** `closed` tells the page whether the order may still be changed. */
const emit = defineEmits(['closed'])

const { t, locale } = useI18n()
const given = ref(null)
const by = ref('')
const writing = ref(false)
const form = reactive({ kind: 'LINK', url: '', note: '', expiresAt: '' })
const busy = ref(false)
const error = ref('')
const turn = ref(0)
const live = computed(() => props.open && !given.value.closedAt)
const started = computed(() => new Date(props.startsAt) <= new Date())

watch(() => props.bookingId, () => { given.value = null; run(() => vendorJobsService.delivery(props.bookingId)) }, { immediate: true })

async function run(action) {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  try {
    given.value = await action()
    by.value = given.value?.deliverBy ?? ''
    turn.value++
    emit('closed', !!given.value?.closedAt)
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

function start() {
  Object.assign(form, { kind: 'LINK', url: '', note: '', expiresAt: '' })
  writing.value = true
}

async function send() {
  const link = form.kind === 'LINK'
  const sent = await run(() => vendorJobsService.deliver(props.bookingId, { kind: form.kind, url: link ? form.url : null, note: form.note || null, expiresAt: link ? fromLocalInput(form.expiresAt) : null }))
  if (sent) writing.value = false
}

async function close() {
  if (await confirmDialog(t('delivery.closeSure'), { confirmLabel: t('delivery.close') })) await run(() => vendorJobsService.close(props.bookingId))
}
</script>

<style scoped src="./job.css"></style>
<style scoped>
.start { justify-self: start; }
.by { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
.by label { display: grid; gap: 4px; font-size: 14px; }
.by input { min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: inherit; font: inherit; }
.fields .kinds { display: flex; flex-wrap: wrap; gap: 4px 18px; }
.fields .kinds label { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.fields .kinds input { width: 20px; min-height: 20px; height: 20px; }
</style>
