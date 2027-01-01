<template>
  <div class="job">
    <button type="button" class="btn btn-ghost btn-sm back" @click="back">← {{ t('job.back') }}</button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button v-if="error && !job" type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>
    <p v-else-if="!job" class="muted">{{ t('common.loading') }}</p>
    <template v-if="job">
      <PageHead :title="job.title || t('deals.booking')" :subtitle="termText(job.startsAt, job.endsAt, locale)" />
      <p v-if="job.cancelled" class="changed" role="status" data-testid="job-cancelled">{{ t('deals.cancelledBecause', { reason: job.cancelledBecause || '—' }) }}</p>
      <p v-else-if="!job.firm" class="changed" role="status">{{ t('job.notFirm') }}</p>
      <p v-if="job.agency" class="muted">{{ t('job.fromAgency', { agency: job.agency.agency, event: job.agency.event, n: job.agency.version }) }}</p>
      <div v-if="job.agency?.otherTerm && !job.cancelled" class="changed" role="status" data-testid="job-other-term">
        <p>{{ t('job.otherTerm', { when: momentText(job.agency.otherTerm, locale) }) }}</p>
        <button v-if="job.manages" type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="run(() => vendorJobsService.followTerm(id))">{{ t('job.followTerm') }}</button>
      </div>
      <JobDay v-if="onTheDay" :key="id" :booking-id="id" :open="!job.cancelled && !closed" :agency="!!job.agency" />
      <JobCard :job="job" :closed="closed" :busy="busy" @edit="editing = true" @attach="(file) => run(() => vendorJobsService.attach(id, file))"
        @detach="detach" @download="download" @confirm="run(() => vendorJobsService.confirm(id, job.stamp), true)" />
      <section v-if="job.agency && job.firm && job.manages && !closed" class="job-card">
        <h2>{{ t('job.changes') }}</h2>
        <DateChanges :changes="job.changes" side="vendor" :term="job" :can-ask="job.agency.open" :busy="busy" @ask="(change) => run(() => vendorJobsService.askChange(id, change))" @answer="run(() => vendorJobsService.withdrawChange(id))" />
        <button type="button" class="deal-btn deal-btn--quiet off" data-testid="job-call-off" @click="reason = ''; calling = true">{{ t('job.callOff') }}</button>
      </section>
      <JobTasks v-if="job.firm || job.cancelled" :booking-id="id" :manages="job.manages" :open="!job.cancelled && !closed" :vendor-type="vendorType" />
      <JobDelivery v-if="(job.firm || job.cancelled) && (!job.cancelled || job.manages)" :key="id" :booking-id="id" :manages="job.manages" :open="!job.cancelled" :starts-at="job.startsAt" @closed="closed = $event" />
      <JobMoney v-if="(job.firm || job.cancelled) && can('vendor:quotes')" :booking-id="id" :issuer="vendorName" />
      <JobForm :open="editing" :job="job" @close="editing = false" @saved="saved" />
      <BaseModal :open="calling" :title="t('job.callOff')" @close="calling = false">
        <form id="job-off" class="fields" @submit.prevent="callOff">
          <p>{{ t('job.callOffMeans') }}</p>
          <label>{{ t('deals.cancelReason') }}<textarea v-model.trim="reason" rows="3" maxlength="300" required data-testid="job-off-reason"></textarea></label>
        </form>
        <template #footer>
          <button type="button" class="dialog-btn" @click="calling = false">{{ t('deals.keepBooking') }}</button>
          <button type="submit" form="job-off" class="dialog-btn dialog-btn--main" :disabled="busy || !reason" data-testid="job-off-send">{{ t('job.callOff') }}</button>
        </template>
      </BaseModal>
    </template>
  </div>
</template>

<script setup>
/** One job, for whoever runs the calendar and for whoever goes to it; the server decides what each may (VD-52). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import DateChanges from '@/components/deals/DateChanges.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import JobCard from '@/components/vendor/job/JobCard.vue'
import JobDay from '@/components/vendor/job/JobDay.vue'
import JobDelivery from '@/components/vendor/job/JobDelivery.vue'
import JobForm from '@/components/vendor/job/JobForm.vue'
import JobMoney from '@/components/vendor/job/JobMoney.vue'
import JobTasks from '@/components/vendor/job/JobTasks.vue'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { usePrivileges } from '@/composables/usePrivileges'
import { getErrorMessage } from '@/services/apiError'
import { vendorJobsService } from '@/services/vendorJobs.service'
import { vendorPortalService } from '@/services/vendorPortal.service'
import { termText } from '@/utils/termText'

const { t, locale } = useI18n()
const { can } = usePrivileges()
const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.bookingId))
const job = ref(null)
const error = ref('')
const busy = ref(false)
const editing = ref(false)
/** A closed job is read, not changed. */
const closed = ref(false)
const calling = ref(false)
const reason = ref('')
/** Which ready list of work is offered first. */
const vendorType = ref('')
const vendorName = ref('')
vendorPortalService.me().then((me) => {
  const { type, name } = me?.data ?? me ?? {}
  vendorType.value = type ?? ''
  vendorName.value = name ?? ''
}).catch(() => {})

/** From two days before, as on the server; afterwards it stays to be read. */
const EARLY = 2 * 24 * 3600 * 1000
const onTheDay = computed(() => job.value?.firm && new Date(job.value.startsAt) - Date.now() < EARLY)

watch(id, load, { immediate: true })

async function load() {
  const asked = id.value
  error.value = ''
  try {
    const read = await vendorJobsService.read(asked)
    if (asked === id.value) job.value = read
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

/** @param {boolean} again read the newest when the server says this one is no longer it */
async function run(action, again = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    job.value = await action()
  } catch (failure) {
    if (again && failure.status === 409) await load()
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function saved(now) {
  job.value = now
  editing.value = false
}

async function callOff() {
  await run(() => vendorJobsService.callOff(id.value, reason.value))
  calling.value = false
}

async function detach(file) {
  if (await confirmDialog(t('job.detachSure', { name: file.name }), { danger: true })) await run(() => vendorJobsService.detach(id.value, file.id))
}

async function download(file) {
  try {
    saveBlob(await vendorJobsService.file(id.value, file.id), file.name)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

const back = () => (window.history.state?.back ? router.back() : router.push({ name: 'vendor.work', params: { lang: locale.value } }))
</script>

<style scoped src="@/components/vendor/job/job.css"></style>
<style scoped src="@/components/deals/deals.css"></style>
<style scoped>
.job { display: grid; gap: 14px; max-width: 820px; }
.job > p { margin: 0; }
.back, .off { justify-self: start; }
</style>
