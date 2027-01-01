<template>
  <div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <section :data-testid="`${words}-transfer`">
      <h3>{{ t(`${words}Transfer.title`) }}</h3>
      <p class="hint">{{ t(`${words}Transfer.hint`) }}</p>
      <div v-if="offer" class="look">
        <p>{{ t(`${words}Transfer.waiting`, { name: offer.to, day: day(offer.expiresAt) }) }}</p>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="withdraw">{{ t(`${words}Transfer.withdraw`) }}</button>
      </div>
      <p v-else-if="loaded && !people.length" class="hint">{{ t(`${words}Transfer.nobody`) }}</p>
      <form v-else class="acts" @submit.prevent="give">
        <label>{{ t(`${words}Transfer.to`) }}
          <select v-model="to" required>
            <option value="" disabled>{{ t(`${words}Transfer.choose`) }}</option>
            <option v-for="one in people" :key="one.id" :value="one.id">{{ one.name || '—' }}</option>
          </select>
        </label>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !to">{{ t(`${words}Transfer.offer`) }}</button>
      </form>
    </section>

    <section v-if="closing" :data-testid="`${words}-closing`">
      <h3>{{ t(`${words}Closing.title`) }}</h3>
      <p class="hint">{{ t(`${words}Closing.hint`) }}</p>
      <ClosingSurvey :survey="closing.survey" :words="words" />
      <div v-if="closing.request?.status === 'OPEN'" class="look">
        <p>{{ t(closing.request.needsReview ? `${words}Closing.review` : `${words}Closing.sent`, { day: day(closing.request.createdAt) }) }}</p>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="withdrawClosing">{{ t(`${words}Closing.withdraw`) }}</button>
      </div>
      <!-- A vendor's team still opens its records after closing; an agency's cannot sign in. -->
      <p v-else-if="closing.request?.status === 'CLOSED' && closing.survey.isPublic === false" class="look">{{ t('vendorClosing.closed') }}</p>
      <form v-else @submit.prevent="ask">
        <p v-if="closing.request?.status === 'REFUSED'" class="look">{{ t(`${words}Closing.refused`, { note: closing.request.note || '—' }) }}</p>
        <p v-if="closing.survey.open" class="hint">{{ t(`${words}Closing.stillOpen`) }}</p>
        <label>{{ t(`${words}Closing.reason`) }}<textarea v-model="reason" rows="3" maxlength="1000"></textarea></label>
        <div class="acts"><button type="submit" class="btn btn-ghost btn-sm error" :disabled="busy">{{ t(`${words}Closing.ask`) }}</button></div>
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
import { agencyHandoverService, vendorHandoverService } from '@/services/agencyHandover.service'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { getUserId } from '@/services/auth.service'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { formatDay } from '@/utils/agencyFormat.js'

const props = defineProps({
  /** Which words: an agency's, or a vendor's business profile (VD-77). */
  words: { type: String, default: 'agency' },
})
const service = props.words === 'vendor' ? vendorHandoverService : agencyHandoverService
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

async function team() {
  if (props.words === 'vendor') {
    return (unwrap(await vendorWorkspaceService.team()) ?? [])
      .map((one) => ({ id: one.id, name: [one.firstName, one.lastName].filter(Boolean).join(' ') || one.email }))
  }
  const home = await agencyWorkspaceService.home()
  return (home?.data?.data ?? home?.data)?.team?.members ?? []
}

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
    offer.value = await service.transfer()
    people.value = (await team()).filter((one) => one.id !== getUserId())
    loaded.value = true
  })
  run(async () => { closing.value = await service.closing() })
})

async function give() {
  const name = people.value.find((one) => one.id === to.value)?.name || ''
  if (!(await confirmDialog(t(`${props.words}Transfer.sure`, { name }), { confirmLabel: t(`${props.words}Transfer.offer`) }))) return
  await run(async () => { offer.value = await service.offer(to.value) })
}
const withdraw = () => run(async () => { offer.value = await service.withdraw() })

async function ask() {
  if (!(await confirmDialog(t(`${props.words}Closing.sure`), { danger: true, confirmLabel: t(`${props.words}Closing.ask`) }))) return
  await run(async () => { closing.value = await service.askClosing(reason.value.trim() || null) })
}
const withdrawClosing = () => run(async () => { closing.value = await service.withdrawClosing() })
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
