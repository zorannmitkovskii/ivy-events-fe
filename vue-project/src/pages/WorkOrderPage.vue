<template>
  <main class="sheet">
    <p v-if="state === 'loading'" role="status">{{ t('common.loading') }}</p>
    <section v-else-if="state !== 'ready'" class="paper" role="alert">
      <h1>{{ t(state === 'closed' ? 'workOrder.closed' : 'workOrder.failed') }}</h1>
      <p>{{ t(state === 'closed' ? 'workOrder.closedHint' : 'workOrder.failedHint') }}</p>
      <button v-if="state === 'failed'" type="button" class="main" @click="load">{{ t('directory.retry') }}</button>
    </section>
    <article v-else class="paper">
      <p class="from">{{ sheet.agency }}</p>
      <h1>{{ t('workOrder.title', { vendor: sheet.vendor }) }}</h1>
      <p class="about">{{ sheet.event }} · {{ sheet.service }}</p>
      <dl>
        <div><dt>{{ t('workOrder.date') }}</dt><dd>{{ dayText(sheet.date, locale) }}</dd></div>
        <div><dt>{{ t('workOrder.arrives') }}</dt><dd>{{ clock(sheet.arrivesAt) }}<template v-if="sheet.endsAt">, {{ t('workOrder.till', { time: clock(sheet.endsAt) }) }}</template></dd></div>
        <div><dt>{{ t('workOrder.place') }}</dt><dd>{{ sheet.place }}</dd></div>
        <div><dt>{{ t('workOrder.contact') }}</dt><dd>{{ sheet.contactName }}, <a :href="`tel:${sheet.contactPhone.replace(/[^+\d]/g, '')}`">{{ sheet.contactPhone }}</a></dd></div>
      </dl>
      <h2>{{ t('workOrder.duties') }}</h2>
      <p class="duties">{{ sheet.duties }}</p>
      <template v-if="sheet.files.length">
        <h2>{{ t('workOrder.files') }}</h2>
        <button v-for="file in sheet.files" :key="file.id" type="button" class="file" @click="download(file)">{{ file.name }}</button>
      </template>
      <p v-if="sheet.confirmed" class="done" role="status" data-testid="work-order-done">✓ {{ t('workOrder.thanks') }}</p>
      <form v-else novalidate @submit.prevent="confirm">
        <p v-if="sheet.confirmedBefore" class="changed" data-testid="work-order-changed">{{ t('workOrder.changed') }}</p>
        <label for="order-name">{{ t('workOrder.yourName') }}</label>
        <input id="order-name" v-model.trim="name" type="text" maxlength="160" autocomplete="name" :aria-invalid="!!problem && !name" />
        <button type="submit" class="main" :disabled="busy">{{ t('workOrder.confirm') }}</button>
      </form>
      <p v-if="problem" class="err" role="alert">{{ problem }}</p>
      <p class="version">{{ t('workOrder.version', { n: sheet.version }) }}</p>
    </article>
  </main>
</template>

<script setup>
/** What a vendor sees on the link the agency sent: its own order and nothing else of the event (AG-88). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { dayText } from '@/composables/useAdminNames'
import { saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'
import { workOrdersService } from '@/services/workOrders.service'

const { t, locale } = useI18n()
const token = String(useRoute().params.token)
const state = ref('loading')
const sheet = ref(null)
const name = ref('')
const busy = ref(false)
const problem = ref('')
const clock = (time) => (time || '').slice(0, 5)

async function load() {
  try {
    sheet.value = await workOrdersService.read(token)
    state.value = 'ready'
  } catch (failure) {
    state.value = (failure?.status ?? failure?.response?.status) === 404 ? 'closed' : 'failed'
  }
}

async function confirm() {
  if (busy.value) return
  problem.value = name.value ? '' : t('workOrder.needName')
  if (problem.value) return
  busy.value = true
  try {
    sheet.value = await workOrdersService.confirm(token, sheet.value.version, name.value)
  } catch (failure) {
    problem.value = failure?.errorCode === 'CONFLICT_WORK_ORDER_CHANGED' ? '' : getErrorMessage(failure)
    // A newer version is shown before anybody says yes to it.
    await load()
  } finally {
    busy.value = false
  }
}

async function download(file) {
  problem.value = ''
  try {
    saveBlob(await workOrdersService.file(token, file.id), file.name)
  } catch {
    problem.value = t('workOrder.fileFailed')
  }
}

onMounted(load)
</script>

<style scoped>
.sheet { min-height: 100vh; padding: 24px 16px 48px; background: #f6f3ec; color: #22302a; font-size: 16px; line-height: 1.5; }
.paper { max-width: 640px; margin: 0 auto; padding: 28px 24px; border-radius: 16px; background: #fff; overflow-wrap: anywhere; }
h1 { margin: 0 0 4px; font-size: 24px; line-height: 1.25; }
h2 { margin: 20px 0 4px; font-size: 16px; }
p { margin: 0 0 8px; }
.from { font-weight: 600; }
dl { margin: 16px 0 0; }
dl div { padding: 10px 0; border-top: 1px solid #e3ded2; }
dt { font-size: 14px; color: #52605a; }
dd { margin: 0; font-weight: 600; }
a { color: inherit; }
.duties { white-space: pre-line; }
.file { display: block; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: underline; cursor: pointer; }
form { margin-top: 20px; padding-top: 16px; border-top: 1px solid #e3ded2; }
label { display: block; margin-bottom: 6px; font-weight: 600; }
input { box-sizing: border-box; width: 100%; min-height: 48px; padding: 0 14px; border: 1px solid #b9bfb7; border-radius: 10px; background: #fff; color: inherit; font: inherit; }
.main { width: 100%; min-height: 48px; margin-top: 12px; border: 0; border-radius: 999px; background: #245c3f; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.main:disabled { opacity: 0.6; }
.done { margin-top: 20px; padding: 12px 14px; border-radius: 10px; background: #e6f0e9; color: #1d4b33; font-weight: 600; }
.changed { padding: 12px 14px; border-radius: 10px; background: #fbeedd; color: #6b3f0b; font-weight: 600; }
.err { margin-top: 10px; color: #a4312a; font-weight: 600; }
.version { margin: 16px 0 0; font-size: 14px; color: #52605a; }
</style>
