<template>
  <div>
    <DeliveredVersions :key="turn" :versions="given.versions" :deliver-by="given.deliverBy" can-answer :busy="busy" @answer="answer" />
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** The receiving side: a client with an account, or an agency for its own service (VD-56). */
import { ref, watch } from 'vue'
import DeliveredVersions from '@/components/deals/DeliveredVersions.vue'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({
  /** whose it is; another one is read again */
  of: { type: String, required: true },
  read: { type: Function, required: true },
  reply: { type: Function, required: true },
})
const NOTHING = { versions: [], deliverBy: null }
const given = ref(NOTHING)
const busy = ref(false)
const error = ref('')
const turn = ref(0)

/** Beside the booking: without it the card still stands. */
watch(() => props.of, async () => { given.value = await props.read().catch(() => null) ?? NOTHING }, { immediate: true })

async function answer(id, received, note) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    given.value = await props.reply(id, received, note) ?? NOTHING
    turn.value++
  } catch (failure) {
    error.value = getErrorMessage(failure)
    if (failure.status === 409) given.value = await props.read().catch(() => given.value)
  } finally {
    busy.value = false
  }
}
</script>
