<template>
  <form class="follow-up" data-testid="inquiry-plan" @submit.prevent="save">
    <label>{{ t('vendorWork.plan.on') }}<input v-model="on" type="date" :min="today" data-testid="plan-day" /></label>
    <label v-if="people.length > 1 || ownerId">{{ t('vendorWork.plan.owner') }}
      <select v-model="who" data-testid="plan-owner">
        <option value="">{{ t('vendorWork.plan.everybody') }}</option>
        <option v-if="ownerId && !people.some((one) => one.id === ownerId)" :value="ownerId">{{ ownerName }}</option>
        <option v-for="one in people" :key="one.id" :value="one.id">{{ one.name }}</option>
      </select>
    </label>
    <button type="submit" class="btn btn-ghost btn-sm" :disabled="saving || !changed" data-testid="plan-save">{{ t('common.save') }}</button>
    <p v-if="late" class="late" data-testid="plan-late">{{ t('vendorWork.plan.late') }}</p>
    <p v-if="error" class="late" role="alert">{{ error }}</p>
  </form>
</template>

<script setup>
/** Whom the request belongs to and when to get in touch again (VD-35). */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'

const props = defineProps({
  inquiryId: { type: String, required: true },
  followUpOn: { type: String, default: '' },
  ownerId: { type: String, default: '' },
  ownerName: { type: String, default: '' },
})
const emit = defineEmits(['changed'])
const { t } = useI18n()
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Skopje' }).format(new Date())
const on = ref('')
const who = ref('')
const people = ref([])
const saving = ref(false)
const error = ref('')
const changed = computed(() => on.value !== props.followUpOn || who.value !== props.ownerId)
const late = computed(() => !!props.followUpOn && props.followUpOn < today)

watch(() => [props.inquiryId, props.followUpOn, props.ownerId], () => {
  on.value = props.followUpOn
  who.value = props.ownerId
  error.value = ''
}, { immediate: true })

onMounted(async () => {
  try {
    const found = unwrap(await vendorWorkspaceService.people())
    people.value = Array.isArray(found) ? found : []
  } catch {
    // The day can still be planned; whose it is stays as it was.
  }
})

async function save() {
  saving.value = true
  error.value = ''
  try {
    const { followUpOn = null, ownerId = null, ownerName = null } = unwrap(
      await vendorWorkspaceService.planInquiry(props.inquiryId, { on: on.value || null, ownerId: who.value || null })) ?? {}
    emit('changed', { followUpOn, ownerId, ownerName })
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.follow-up { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin: 0 0 14px; }
.follow-up label { display: grid; gap: 5px; flex: 1 1 160px; max-width: 260px; color: var(--ink-3); font-size: 12px; font-weight: 600; }
.follow-up input, .follow-up select { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.late { width: 100%; margin: 0; color: var(--rose-ink); font-size: 14px; }
</style>
