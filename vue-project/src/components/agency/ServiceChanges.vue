<template>
  <div v-if="changes.length" data-testid="service-changes">
    <DateChanges :changes="changes" side="client" :term="changes[0]" :busy="busy" @answer="answer" />
    <p v-if="problem" role="alert">{{ problem }}</p>
  </div>
</template>

<script setup>
/** What the vendor on Ivy wants to change in their work order; a yes moves the service and sends the order again (VD-55). */
import { ref, watch } from 'vue'
import DateChanges from '@/components/deals/DateChanges.vue'
import { getErrorMessage } from '@/services/apiError'
import { workOrdersService } from '@/services/workOrders.service'

const props = defineProps({ eventId: { type: String, required: true }, serviceId: { type: String, required: true } })
const emit = defineEmits(['changed'])
const changes = ref([])
const busy = ref(false)
const problem = ref('')

/** Beside the service: without it the row still stands. */
watch(() => props.serviceId, async (id) => { changes.value = await workOrdersService.changes(props.eventId, id).catch(() => []) }, { immediate: true })

async function answer(yes) {
  const open = changes.value.find((one) => one.status === 'ASKED')
  if (!open || busy.value) return
  busy.value = true
  problem.value = ''
  try {
    changes.value = await workOrdersService.answerChange(props.eventId, props.serviceId, open.id, yes)
    if (yes) emit('changed')
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>
