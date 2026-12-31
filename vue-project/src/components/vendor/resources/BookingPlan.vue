<template>
  <section v-if="plan && (choices.length || plan.uses.length)" class="booking-plan" data-testid="booking-plan">
    <header>
      <b>{{ t('resources.onJob') }}</b>
      <button v-if="!form" type="button" class="deal-btn" data-testid="plan-edit" @click="edit">{{ t(plan.uses.length ? 'vendorServices.edit' : 'resources.assign') }}</button>
    </header>
    <template v-if="!form">
      <p v-if="facts" class="quiet">{{ facts }}</p>
      <ul v-if="plan.uses.length" class="uses">
        <li v-for="use in plan.uses" :key="use.resourceId">
          <span>{{ useText(use) }}</span>
          <template v-if="use.kind === 'EQUIPMENT' && plan.firm">
            <button v-if="!use.handedOutAt" type="button" class="deal-btn" :disabled="busy" @click="run(() => vendorResourcesService.handOut(bookingId, use.resourceId))">{{ t('resources.handOut') }}</button>
            <form v-else-if="!use.returnedAt" class="back" @submit.prevent="takeBack(use)">
              <label><span>{{ t('resources.damaged') }}</span><input v-model.number="damaged[use.resourceId]" type="number" min="0" :max="use.quantity" placeholder="0" /></label>
              <button type="submit" class="deal-btn" :disabled="busy">{{ t('resources.takeBack') }}</button>
            </form>
          </template>
        </li>
      </ul>
      <p v-else class="quiet">{{ t('resources.nobody') }}</p>
    </template>
    <form v-else novalidate @submit.prevent="save">
      <div class="pair">
        <label v-if="services.length"><span>{{ t('resources.service') }}</span>
          <select v-model="form.serviceId" @change="fillFromService"><option :value="null">—</option><option v-for="service in services" :key="service.id" :value="service.id">{{ service.name }}</option></select></label>
        <label><span>{{ t('resources.place') }}</span><input v-model.trim="form.place" maxlength="120" :placeholder="t('resources.placeHint')" data-testid="plan-place" /></label>
        <label><span>{{ t('resources.travel') }}</span><input v-model.number="form.travelMinutes" type="number" min="0" max="1440" /></label>
        <label><span>{{ t('resources.guests') }}</span><input v-model.number="form.guests" type="number" min="1" max="100000" data-testid="plan-guests" /></label>
      </div>
      <ResourcePicker v-model="form.resources" :choices="choices" />
      <div class="actions">
        <button type="button" class="deal-btn" @click="form = null">{{ t('common.cancel') }}</button>
        <button type="submit" class="deal-btn deal-btn--main" :disabled="busy" data-testid="plan-save">{{ t('common.save') }}</button>
      </div>
    </form>
    <ul v-if="!form && plan.problems.length" class="problems" data-testid="plan-problems">
      <li v-for="(problem, index) in plan.problems" :key="index">{{ problemText(problem) }}</li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** Who does one job, where, and what does not work out (VD-38, VD-39, VD-41, VD-45). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ResourcePicker from '@/components/vendor/resources/ResourcePicker.vue'
import { usePlanWords } from '@/composables/usePlanWords'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { vendorServicesService } from '@/services/vendorServices.service'
import { unwrap } from '@/services/vendorWorkspace.service'

const props = defineProps({ bookingId: { type: String, required: true } })
const emit = defineEmits(['changed'])

const { t, locale } = useI18n()
const { problemText } = usePlanWords()
const plan = ref(null)
const choices = ref([])
const services = ref([])
const form = ref(null)
const busy = ref(false)
const error = ref('')
const damaged = reactive({})

const facts = computed(() => [
  services.value.find((service) => service.id === plan.value.serviceId)?.name, plan.value.place,
  plan.value.guests && t('resources.guestCount', { n: plan.value.guests }),
].filter(Boolean).join(' · '))

const useText = (use) => [
  use.kind === 'EQUIPMENT' ? `${use.name} × ${use.quantity}` : use.name,
  use.layout,
  use.kind === 'EQUIPMENT' && (use.returnedAt ? t('resources.returned', { when: momentText(use.returnedAt, locale.value) })
    : t(use.handedOutAt ? 'resources.outUntil' : 'resources.period', { from: momentText(use.from, locale.value), when: momentText(use.until, locale.value) })),
  use.damaged && t('resources.damagedCount', { n: use.damaged }),
].filter(Boolean).join(' · ')

watch(() => props.bookingId, load, { immediate: true })

async function load() {
  const id = props.bookingId
  form.value = null
  try {
    const [now, free, list] = await Promise.all([
      vendorResourcesService.plan(id), vendorResourcesService.choices(id), vendorServicesService.priceList().catch(() => null)])
    if (id !== props.bookingId) return
    plan.value = take(now)
    choices.value = listOf(free)
    services.value = listOf(list)
  } catch {
    // A member without the calendar, or a vendor who keeps none of this: the booking is whole without it.
    plan.value = null
  }
}

const take = (response) => {
  const one = unwrap(response)
  return Array.isArray(one?.uses) ? one : null
}
const listOf = (response) => {
  const list = response && unwrap(response)
  return Array.isArray(list) ? list : []
}

function edit() {
  error.value = ''
  const { serviceId, place, travelMinutes, guests, uses } = plan.value
  form.value = {
    serviceId, place: place ?? '', travelMinutes, guests,
    resources: uses.map((use) => ({
      resourceId: use.resourceId, layout: use.layout, quantity: use.kind === 'EQUIPMENT' ? use.quantity : null,
      from: use.kind === 'EQUIPMENT' ? use.from : null, until: use.kind === 'EQUIPMENT' ? use.until : null,
    })),
  }
}

/** Whoever usually does this service is ticked, when nobody is yet. */
function fillFromService() {
  const usual = services.value.find((service) => service.id === form.value.serviceId)?.work?.resources ?? []
  if (form.value.resources.length) return
  form.value.resources = choices.value.filter((one) => usual.includes(one.resourceId))
    .map((one) => ({ resourceId: one.resourceId, quantity: one.kind === 'EQUIPMENT' ? 1 : null, layout: null, from: null, until: null }))
}

const number = (value) => (typeof value === 'number' ? value : null)

async function save() {
  const { serviceId, place, travelMinutes, guests, resources } = form.value
  const done = await run(() => vendorResourcesService.assign(props.bookingId, {
    serviceId, place: place || null, travelMinutes: number(travelMinutes), guests: number(guests), resources,
  }))
  if (done) form.value = null
}

const takeBack = (use) => run(() => vendorResourcesService.takeBack(props.bookingId, use.resourceId, number(damaged[use.resourceId]) ?? 0))

async function run(action) {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  try {
    plan.value = take(await action()) ?? plan.value
    choices.value = listOf(await vendorResourcesService.choices(props.bookingId).catch(() => null))
    emit('changed')
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../../deals/deals.css"></style>
<style scoped>
.booking-plan { display: grid; gap: 8px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 14px; }
.booking-plan header, .uses li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.booking-plan p { margin: 0; }
.quiet { color: var(--ink-2); }
.uses { margin: 0; padding: 0; list-style: none; }
.uses li { padding: 6px 0; overflow-wrap: anywhere; }
.booking-plan form { display: grid; gap: 10px; }
.booking-plan .back { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
.back label { width: 110px; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); align-items: end; gap: 10px; }
.pair label, .back label { display: grid; gap: 4px; font-size: 13px; }
.pair input, .pair select, .back input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.problems { margin: 0; padding: 10px 12px 10px 28px; border-radius: 10px; background: #f7e1df; color: #8c2a24; }
.error { color: var(--rose-ink, #a4312a); }
</style>
