<template>
  <BaseModal :open="!!member" :title="t('leaving.title', { name })" @close="$emit('close')">
    <p v-if="!leaving && !error">{{ t('common.loading') }}</p>
    <div v-if="leaving" class="leaving">
      <p>{{ t('leaving.what') }}</p>
      <template v-if="leaving.jobs.length || leaving.inquiries || leaving.tasks">
        <p v-if="leaving.jobs.length"><b>{{ t('leaving.jobs', { n: leaving.jobs.length }) }}</b></p>
        <ul><li v-for="job in leaving.jobs.slice(0, 8)" :key="job.bookingId">{{ job.title || t('deals.booking') }} · {{ momentText(job.startsAt, locale) }}</li></ul>
        <p v-if="leaving.inquiries">{{ t('leaving.inquiries', { n: leaving.inquiries }) }}</p>
        <p v-if="leaving.tasks">{{ t('leaving.tasks', { n: leaving.tasks }) }}</p>
        <label>{{ t('leaving.who') }}
          <select v-model="to" data-testid="leaving-to">
            <option :value="null">{{ t('leaving.nobody') }}</option>
            <option v-for="one in others" :key="one.id" :value="one.id">{{ one.name }}</option>
          </select>
        </label>
        <p v-if="!to" class="muted">{{ t('leaving.nobodyHint') }}</p>
      </template>
      <p v-else class="muted">{{ t('leaving.none') }}</p>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template #footer>
      <button type="button" class="dialog-btn" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="button" class="dialog-btn dialog-btn--main" :disabled="busy || !leaving" data-testid="leaving-remove" @click="remove">{{ t(to ? 'leaving.handOver' : 'vendorWork.team.remove') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** Somebody leaves the team: what is still ahead of them, and who takes it over (VD-51). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { vendorTeamService } from '@/services/vendorTeam.service'
import { unwrap } from '@/services/vendorWorkspace.service'

const props = defineProps({ member: { type: Object, default: null } })
const emit = defineEmits(['close', 'removed'])

const { t, locale } = useI18n()
const leaving = ref(null)
const people = ref([])
const to = ref(null)
const busy = ref(false)
const error = ref('')
const name = computed(() => [props.member?.firstName, props.member?.lastName].filter(Boolean).join(' ') || props.member?.email || '')
const others = computed(() => people.value.filter((one) => one.kind === 'PERSON' && !one.archived && one.id !== leaving.value?.resourceId))

watch(() => props.member, async (member) => {
  leaving.value = null
  to.value = null
  error.value = ''
  if (!member) return
  try {
    const [ahead, all] = await Promise.all([vendorTeamService.leaving(member.id), vendorResourcesService.list()])
    people.value = unwrap(all) ?? []
    leaving.value = ahead
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}, { immediate: true })

async function remove() {
  busy.value = true
  error.value = ''
  try {
    await vendorTeamService.remove(props.member.id, to.value)
    emit('removed')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.leaving { display: grid; gap: 8px; }
.leaving p { margin: 0; }
.leaving ul { margin: 0; padding-left: 18px; }
.leaving label { display: grid; gap: 5px; font-weight: 600; }
.leaving select { min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-weight: 400; }
.muted { color: var(--ink-3); }
.error { margin: 10px 0 0; color: var(--rose-ink); }
</style>
