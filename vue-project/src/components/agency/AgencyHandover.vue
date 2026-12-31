<template>
  <div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <section data-testid="agency-transfer">
      <h3>{{ t('agencyTransfer.title') }}</h3>
      <p class="hint">{{ t('agencyTransfer.hint') }}</p>
      <div v-if="offer" class="look">
        <p>{{ t('agencyTransfer.waiting', { name: offer.to, day: day(offer.expiresAt) }) }}</p>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="withdraw">{{ t('agencyTransfer.withdraw') }}</button>
      </div>
      <p v-else-if="loaded && !people.length" class="hint">{{ t('agencyTransfer.nobody') }}</p>
      <form v-else class="acts" @submit.prevent="give">
        <label>{{ t('agencyTransfer.to') }}
          <select v-model="to" required>
            <option value="" disabled>{{ t('agencyTransfer.choose') }}</option>
            <option v-for="one in people" :key="one.id" :value="one.id">{{ one.name || '—' }}</option>
          </select>
        </label>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !to">{{ t('agencyTransfer.offer') }}</button>
      </form>
    </section>

    <section v-if="closing" data-testid="agency-closing">
      <h3>{{ t('agencyClosing.title') }}</h3>
      <p class="hint">{{ t('agencyClosing.hint') }}</p>
      <ClosingSurvey :survey="closing.survey" />
      <div v-if="closing.request?.status === 'OPEN'" class="look">
        <p>{{ t(closing.request.needsReview ? 'agencyClosing.review' : 'agencyClosing.sent', { day: day(closing.request.createdAt) }) }}</p>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="withdrawClosing">{{ t('agencyClosing.withdraw') }}</button>
      </div>
      <form v-else @submit.prevent="ask">
        <p v-if="closing.request?.status === 'REFUSED'" class="look">{{ t('agencyClosing.refused', { note: closing.request.note || '—' }) }}</p>
        <p v-if="closing.survey.open" class="hint">{{ t('agencyClosing.stillOpen') }}</p>
        <label>{{ t('agencyClosing.reason') }}<textarea v-model="reason" rows="3" maxlength="1000"></textarea></label>
        <div class="acts"><button type="submit" class="btn btn-ghost btn-sm error" :disabled="busy">{{ t('agencyClosing.ask') }}</button></div>
      </form>
    </section>
  </div>
</template>

<script setup>
/** The owner gives the agency to somebody of the team, or asks for it to be closed (AG-124). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ClosingSurvey from '@/components/agency/ClosingSurvey.vue'
import { confirmDialog } from '@/composables/useConfirm'
import { agencyHandoverService } from '@/services/agencyHandover.service'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { getUserId } from '@/services/auth.service'
import { formatDay } from '@/utils/agencyFormat.js'

const { t, locale } = useI18n()
const day = (value) => formatDay(value, locale.value)
const people = ref([])
const loaded = ref(false)
const offer = ref(null)
const to = ref('')
const closing = ref(null)
const reason = ref('')
const busy = ref(false)
const error = ref('')

async function run(work) {
  busy.value = true
  error.value = ''
  try {
    await work()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  run(async () => {
    offer.value = await agencyHandoverService.transfer()
    const home = await agencyWorkspaceService.home()
    people.value = ((home?.data?.data ?? home?.data)?.team?.members ?? []).filter((one) => one.id !== getUserId())
    loaded.value = true
  })
  run(async () => { closing.value = await agencyHandoverService.closing() })
})

async function give() {
  const name = people.value.find((one) => one.id === to.value)?.name || ''
  if (!(await confirmDialog(t('agencyTransfer.sure', { name }), { confirmLabel: t('agencyTransfer.offer') }))) return
  await run(async () => { offer.value = await agencyHandoverService.offer(to.value) })
}
const withdraw = () => run(async () => { offer.value = await agencyHandoverService.withdraw() })

async function ask() {
  if (!(await confirmDialog(t('agencyClosing.sure'), { danger: true, confirmLabel: t('agencyClosing.ask') }))) return
  await run(async () => { closing.value = await agencyHandoverService.askClosing(reason.value.trim() || null) })
}
const withdrawClosing = () => run(async () => { closing.value = await agencyHandoverService.withdrawClosing() })
</script>

<style scoped>
h3 { margin: 0 0 4px; font-size: 18px; }
section + section { margin-top: 30px; }
.hint { color: var(--ink-3); font-size: 13px; }
.record { padding: 16px 0; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
.record h4 { margin: 0; font-size: 16px; }
.acts { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-top: 10px; }
.acts label { color: var(--ink-3); font-size: 12.5px; font-weight: 600; }
.acts input, .acts select, textarea { display: block; min-height: 44px; margin-top: 4px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.acts input { width: 110px; }
textarea { width: 100%; max-width: 560px; }
.list { max-height: 300px; margin: 8px 0; padding: 0; overflow-y: auto; list-style: none; }
.list li { padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.list small { display: block; color: var(--ink-3); font-size: 12.5px; }
.look { margin-top: 12px; padding: 14px; border-radius: 12px; background: var(--mist-2); }
.look h5 { margin: 10px 0 0; font-size: 14px; }
.error { color: var(--rose-ink); }
.choices { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 10px 0; }
.choices label { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 14px; }
</style>
