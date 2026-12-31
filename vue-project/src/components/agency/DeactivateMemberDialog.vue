<template>
  <BaseModal :open="!!member" :title="t('deactivateMember.title', { name: member?.name })" @close="$emit('close')">
    <p v-if="loading" role="status">{{ t('memberAccess.loading') }}</p>
    <p v-else-if="failed" role="alert">{{ failed }} <button type="button" class="link" @click="load">{{ t('memberAccess.retry') }}</button></p>
    <form v-else-if="work" id="deactivate-member" class="form" novalidate @submit.prevent="save">
      <p class="wide">{{ t('deactivateMember.what') }}</p>
      <p v-if="work.invites" class="wide" data-testid="leaving-invites">{{ t('deactivateMember.invites', { n: work.invites }) }}</p>
      <template v-if="work.events.length">
        <label v-if="work.events.length > 1" class="wide"><span>{{ t('deactivateMember.all') }}</span>
          <select id="handover-all" class="input" @change="everything($event.target.value)"><option value="">{{ t('deactivateMember.choose') }}</option><option v-for="one in work.colleagues" :key="one.id" :value="one.id">{{ one.name }}</option></select>
        </label>
        <label v-for="event in work.events" :key="event.id" class="wide row" data-testid="handover">
          <span>{{ event.name }}<template v-if="event.date"> · {{ dayText(event.date, locale) }}</template></span>
          <small>{{ holds(event) }}</small>
          <select v-model="to[event.id]" class="input"><option value="">{{ t('deactivateMember.choose') }}</option><option v-for="one in work.colleagues" :key="one.id" :value="one.id">{{ one.name }}</option><option v-if="!event.leads" :value="NOBODY">{{ t('deactivateMember.nobody') }}</option></select>
        </label>
        <p v-if="!work.colleagues.length" class="err wide" role="alert">{{ t('deactivateMember.noColleagues') }}</p>
      </template>
      <p v-else class="wide">{{ t('deactivateMember.nothing') }}</p>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="deactivate-member" :disabled="!work" :loading="busy" data-testid="deactivate-confirm">{{ t('deactivateMember.confirm') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** A colleague leaves: every event they answer for gets somebody first, and all of it moves at once (AG-55). */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { dayText } from '@/composables/useAdminNames'
import { agencyTeamService } from '@/services/agencyTeam.service'
import { getErrorMessage } from '@/services/apiError'

const NOBODY = 'nobody'

/** @prop member `{ id, name }` */
const props = defineProps({ member: { type: Object, default: null } })
const emit = defineEmits(['close', 'done'])
const { t, locale } = useI18n()

const work = ref(null)
const to = reactive({})
const loading = ref(false)
const failed = ref('')
const busy = ref(false)
const problem = ref('')

const holds = (event) => [event.leads && t('deactivateMember.leads'), event.openTasks && t('deactivateMember.tasks', { n: event.openTasks })].filter(Boolean).join(' · ')

watch(() => props.member, () => {
  work.value = null
  if (props.member) load()
}, { immediate: true })

async function load() {
  const { id } = props.member
  loading.value = true
  failed.value = problem.value = ''
  try {
    const found = await agencyTeamService.work(id)
    if (id !== props.member?.id) return
    Object.keys(to).forEach((key) => delete to[key])
    found.events.forEach((event) => { to[event.id] = '' })
    work.value = found
  } catch (failure) {
    failed.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

function everything(colleague) {
  work.value.events.forEach((event) => { to[event.id] = colleague })
}

async function save() {
  if (busy.value) return
  const missing = work.value.events.find((event) => !to[event.id])
  problem.value = missing ? t('deactivateMember.missing', { event: missing.name }) : ''
  if (missing) return
  busy.value = true
  try {
    await agencyTeamService.deactivate(props.member.id, work.value.events.map((event) => ({ eventId: event.id, to: to[event.id] === NOBODY ? null : to[event.id] })))
    emit('done', props.member.id)
  } catch (failure) {
    const message = getErrorMessage(failure)
    // Their work changed meanwhile: show it as it is now, beside why it was refused.
    if (failure?.response?.status === 409 || failure?.status === 409) await load()
    problem.value = message
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.row { padding-top: 10px; border-top: 1px solid var(--line, #ddd); overflow-wrap: anywhere; }
.link { min-height: 44px; border: 0; background: none; color: inherit; text-decoration: underline; cursor: pointer; }
</style>
