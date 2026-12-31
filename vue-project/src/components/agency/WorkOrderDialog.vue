<template>
  <BaseModal :open="!!service" :title="t('workOrder.title', { vendor: service?.vendorName })" @close="$emit('close')">
    <section v-if="order?.token" class="link-box" data-testid="work-order-link">
      <p><b>{{ t(`workOrder.state.${order.state}`) }}</b> · {{ t('workOrder.version', { n: order.version }) }}</p>
      <p v-if="order.confirmedBy">{{ t('workOrder.confirmed', { name: order.confirmedBy, date: momentText(order.confirmedAt, locale) }) }}</p>
      <p>{{ t('workOrder.linkHint') }}</p>
      <div class="ways">
        <button type="button" class="link" data-testid="work-order-copy" @click="copy">{{ t(copied ? 'workOrder.copied' : 'workOrder.copy') }}</button>
        <a class="link" :href="viberHref(message, url)">Viber</a>
        <a class="link" :href="whatsappHref(message, url, '')" target="_blank" rel="noopener">WhatsApp</a>
        <button type="button" class="link" :disabled="busy" data-testid="work-order-withdraw" @click="withdraw">{{ t('workOrder.withdraw') }}</button>
      </div>
    </section>
    <form id="work-order" class="form" novalidate @submit.prevent="save">
      <p class="wide hint">{{ t('workOrder.hint') }}</p>
      <label><span>{{ t('workOrder.date') }} *</span><DateInput v-model="form.date" input-id="order-date" input-class="input" /></label>
      <label><span>{{ t('workOrder.arrives') }} *</span><input id="order-arrives" v-model="form.arrivesAt" class="input" type="time" /></label>
      <label><span>{{ t('workOrder.ends') }}</span><input id="order-ends" v-model="form.endsAt" class="input" type="time" /></label>
      <label><span>{{ t('workOrder.place') }} *</span><input id="order-place" v-model.trim="form.place" class="input" type="text" maxlength="200" /></label>
      <label><span>{{ t('workOrder.contact') }} *</span><input id="order-contact" v-model.trim="form.contactName" class="input" type="text" maxlength="160" autocomplete="off" /></label>
      <label><span>{{ t('workOrder.phone') }} *</span><input id="order-phone" v-model.trim="form.contactPhone" class="input" type="tel" maxlength="40" autocomplete="off" /></label>
      <label class="wide"><span>{{ t('workOrder.duties') }} *</span><textarea id="order-duties" v-model.trim="form.duties" class="input" rows="5" maxlength="4000"></textarea></label>
      <fieldset v-if="papers.length" class="wide papers">
        <legend>{{ t('workOrder.files') }}</legend>
        <label v-for="paper in papers" :key="paper.id"><input v-model="form.files" type="checkbox" :value="paper.id" /> <span>{{ paper.name }}</span></label>
      </fieldset>
      <p v-if="order?.token" class="wide hint">{{ t('workOrder.again') }}</p>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.close') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="work-order" :loading="busy">{{ t(order?.token ? 'workOrder.save' : 'workOrder.make') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** What one vendor has to do and the link they read and confirm it on (AG-88). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { workOrdersService } from '@/services/workOrders.service'
import { viberHref, whatsappHref } from '@/utils/guestMessage'

const props = defineProps({
  eventId: { type: String, required: true },
  eventDate: { type: String, default: '' },
  service: { type: Object, default: null },
  /** `{ orders, papers }` of the event */
  desk: { type: Object, required: true },
})
const emit = defineEmits(['close', 'changed'])
const { t, locale } = useI18n()

const form = reactive({ date: '', arrivesAt: '', endsAt: '', place: '', contactName: '', contactPhone: '', duties: '', files: [] })
const busy = ref(false)
const problem = ref('')
const copied = ref(false)
const clock = (time) => (time || '').slice(0, 5)

const order = computed(() => props.desk.orders.find((one) => one.serviceId === props.service?.id))
/** An older version stays offered while it is the one attached. */
const papers = computed(() => {
  const known = new Set(props.desk.papers.map((paper) => paper.id))
  const older = (order.value?.content.files || []).filter((id) => !known.has(id)).map((id) => ({ id, name: t('workOrder.older') }))
  return [...props.desk.papers, ...older]
})
const url = computed(() => (order.value?.token ? `${window.location.origin}/${locale.value}/work-order/${order.value.token}` : ''))
const message = computed(() => t('workOrder.message', { vendor: props.service?.vendorName }))

watch(() => props.service, (service) => {
  if (!service) return
  const content = order.value?.content
  Object.assign(form, {
    date: service.date || content?.date || props.eventDate, arrivesAt: clock(content?.arrivesAt || service.from), endsAt: clock(content?.endsAt || service.to),
    place: content?.place || service.resource || '', contactName: content?.contactName || '', contactPhone: content?.contactPhone || '',
    duties: content?.duties || '', files: [...(content?.files || [])],
  })
  problem.value = ''
  copied.value = false
}, { immediate: true })

async function run(action) {
  busy.value = true
  problem.value = ''
  copied.value = false
  try {
    emit('changed', await action())
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function save() {
  if (busy.value) return
  const missing = [['date', 'order-date'], ['arrivesAt', 'order-arrives'], ['place', 'order-place'], ['contactName', 'order-contact'], ['contactPhone', 'order-phone'], ['duties', 'order-duties']]
    .find(([field]) => !form[field])
  if (missing) {
    problem.value = t('workOrder.needAll')
    document.getElementById(missing[1])?.focus()
    return
  }
  return run(() => workOrdersService.send(props.eventId, props.service.id, { ...form, endsAt: form.endsAt || null }))
}

async function withdraw() {
  if (await confirmDialog(t('workOrder.confirmWithdraw', { vendor: props.service.vendorName }), { danger: true })) {
    await run(() => workOrdersService.withdraw(props.eventId, props.service.id))
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value)
    copied.value = true
  } catch {
    problem.value = url.value
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.hint { font-size: 14px; opacity: 0.85; }
.link-box { margin-bottom: 16px; padding: 12px 14px; border: 1px solid var(--line, #ddd); border-radius: 12px; font-size: 14px; }
.link-box p { margin: 0 0 4px; overflow-wrap: anywhere; }
.ways { display: flex; flex-wrap: wrap; gap: 0 18px; }
.link { display: inline-flex; align-items: center; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; font-weight: 600; text-decoration: underline; cursor: pointer; }
.papers { min-width: 0; margin: 0; padding: 0; border: 0; }
.papers legend { margin-bottom: 4px; font-size: 14px; font-weight: 600; }
.papers label { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.papers label span { min-width: 0; overflow-wrap: anywhere; }
.papers input { flex: none; width: 20px; height: 20px; }
</style>
