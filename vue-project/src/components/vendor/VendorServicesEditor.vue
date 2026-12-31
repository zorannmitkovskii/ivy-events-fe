<template>
  <section class="services-editor" data-testid="services-editor">
    <p class="help">{{ t('vendorServices.help') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="failed"><button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button></p>
    <p v-else-if="loaded && !offered.length && !form" class="help" data-testid="services-empty">{{ t('vendorServices.empty') }}</p>

    <ul class="list">
      <li v-for="service in offered" :key="service.id">
        <div>
          <strong>{{ service.name }}</strong>
          <p class="help">{{ ownPrice(service) }}</p>
        </div>
        <div class="tools">
          <button type="button" class="btn btn-ghost btn-sm" @click="edit(service)">{{ t('vendorServices.edit') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => vendorServicesService.archive(service.id))">{{ t('vendorServices.archive') }}</button>
        </div>
      </li>
    </ul>

    <form v-if="form" class="form" data-testid="service-form" @submit.prevent="save">
      <label class="field whole-row"><span>{{ t('vendorServices.name') }} *</span><input v-model="form.name" required maxlength="160" /></label>
      <label class="field"><span>{{ t('vendorServices.basis') }}</span>
        <select v-model="form.basis"><option v-for="basis in BASES" :key="basis" :value="basis">{{ t(`vendorServices.basisOf.${basis}`) }}</option></select></label>
      <template v-if="form.basis !== 'AGREEMENT'">
        <label class="field"><span>{{ t('vendorServices.price') }}{{ form.pricePublic ? ' *' : '' }}</span>
          <input v-model.number="form.price" type="number" min="1" step="0.01" :required="form.pricePublic" /></label>
        <label class="price-public whole-row"><input v-model="form.pricePublic" type="checkbox" /> {{ t('vendorServices.pricePublic') }}</label>
      </template>
      <label class="field"><span>{{ t('vendorPortal.currency') }}</span>
        <select v-model="form.currency"><option>MKD</option><option>EUR</option></select></label>
      <label class="field"><span>{{ t('vendorServices.internalPrice') }}</span>
        <input v-model.number="form.internalPrice" type="number" min="1" step="0.01" /></label>
      <label class="field"><span>{{ t('vendorServices.minimum') }}</span><input v-model.number="form.minimum" type="number" min="1" max="100000" /></label>
      <label class="field"><span>{{ t('vendorServices.duration') }}</span><input v-model="form.duration" maxlength="80" :placeholder="t('vendorServices.durationHint')" /></label>
      <label class="field whole-row"><span>{{ t('vendorServices.included') }}</span><textarea v-model="form.included" rows="3" maxlength="1000"></textarea></label>
      <fieldset v-if="form.basis === 'FIXED'" class="whole-row group">
        <legend>{{ t('servicePackage.covers') }}</legend>
        <div class="triple">
          <label class="field"><span>{{ t('servicePackage.quantity') }}</span><input v-model.number="form.covers" type="number" min="1" max="100000" data-testid="covers" /></label>
          <label class="field"><span>{{ t('servicePackage.unit') }}</span>
            <select v-model="form.coversUnit"><option v-for="unit in ['HOUR', 'PERSON']" :key="unit" :value="unit">{{ t(`servicePackage.unitOf.${unit}`) }}</option></select></label>
          <label class="field"><span>{{ t(`servicePackage.oneMore.${form.coversUnit}`) }}</span><input v-model.number="form.extraPrice" type="number" min="0.01" step="0.01" data-testid="extra-price" /></label>
        </div>
      </fieldset>
      <fieldset class="whole-row group">
        <legend>{{ t('servicePackage.extras') }}</legend>
        <div v-for="(extra, index) in form.extras" :key="extra.key" class="triple">
          <label class="field"><span>{{ t('vendorServices.name') }}</span><input v-model="extra.name" required maxlength="120" :data-testid="`extra-name-${index}`" /></label>
          <label class="field"><span>{{ t('servicePackage.price') }}</span><input v-model.number="extra.price" type="number" required min="0.01" step="0.01" :data-testid="`extra-cost-${index}`" /></label>
          <label class="field"><span>{{ t('deals.form.unit') }}</span><input v-model="extra.unit" maxlength="40" :placeholder="t('servicePackage.unitHint')" /></label>
          <button type="button" class="btn btn-ghost btn-sm" @click="form.extras.splice(index, 1)">{{ t('common.remove') }}</button>
        </div>
        <button v-if="form.extras.length < 20" type="button" class="btn btn-ghost btn-sm" data-testid="add-extra" @click="form.extras.push(blankExtra())">+ {{ t('servicePackage.addExtra') }}</button>
      </fieldset>
      <fieldset class="whole-row group">
        <legend>{{ t('resources.work.title') }}</legend>
        <div class="triple">
          <label v-for="field in ['minutes', 'setup', 'teardown', 'travel', 'changeDays']" :key="field" class="field"><span>{{ t(`resources.work.${field}`) }}</span>
            <input v-model.number="form.work[field]" type="number" :min="field === 'minutes' ? 1 : 0" :data-testid="`work-${field}`" /></label>
        </div>
        <div v-if="performers.length" class="performers">
          <span>{{ t('resources.work.who') }}</span>
          <label v-for="one in performers" :key="one.id"><input v-model="form.work.resources" type="checkbox" :value="one.id" /> {{ one.name }}</label>
        </div>
      </fieldset>
      <div class="tools whole-row">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">{{ t('vendorServices.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="form = null">{{ t('vendorPortal.cancel') }}</button>
      </div>
    </form>
    <button v-else-if="loaded" type="button" class="btn btn-ghost btn-sm" data-testid="add-service" @click="edit()">+ {{ t('vendorServices.add') }}</button>

    <PriceRulesEditor v-if="loaded" :services="offered" />

    <details v-if="archived.length" class="archived">
      <summary>{{ t('vendorServices.archived', { n: archived.length }) }}</summary>
      <ul class="list">
        <li v-for="service in archived" :key="service.id">
          <span>{{ service.name }}</span>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => vendorServicesService.archive(service.id, false))">{{ t('vendorServices.restore') }}</button>
        </li>
      </ul>
    </details>
  </section>
</template>

<script setup>
/**
 * The owner's services and prices (VD-09). They are public as soon as they are saved: a price
 * is the owner's own word and waits for nobody. The internal price never leaves this screen.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PriceRulesEditor from '@/components/vendor/PriceRulesEditor.vue'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { BASES, vendorServicesService } from '@/services/vendorServices.service'
import { getErrorMessage } from '@/services/apiError'
import { servicePrice } from '@/utils/servicePrice'
import { formatMoney } from '@/utils/agencyFormat.js'

const emit = defineEmits(['changed'])
const { t, locale } = useI18n()

const services = ref([])
const loaded = ref(false)
const failed = ref(false)
const busy = ref(false)
const error = ref('')
const form = ref(null)

const offered = computed(() => services.value.filter((service) => !service.archived))
const archived = computed(() => services.value.filter((service) => service.archived))

const ownPrice = (service) => [
  service.price != null && !service.pricePublic
    ? `${servicePrice(service, t, locale.value)} (${t('vendorServices.notPublic')})` : servicePrice(service, t, locale.value),
  service.covered && t(`servicePackage.covered.${service.covered.unit}`, { n: service.covered.quantity }),
  service.extras?.length && t('servicePackage.extrasOf', { names: service.extras.map((extra) => extra.name).join(', ') }),
  service.internalPrice != null && `${t('vendorServices.internalPrice')}: ${formatMoney(service.internalPrice, service.currency, locale.value)}`,
].filter(Boolean).join(' · ')

onMounted(load)

/** Whoever and whatever a service may need, when the vendor keeps such a list (VD-38). */
const performers = ref([])
onMounted(async () => {
  try {
    performers.value = listOf(await vendorResourcesService.list()).filter((one) => !one.archived)
  } catch {
    performers.value = []
  }
})

async function load() {
  error.value = ''
  try {
    services.value = listOf(await vendorServicesService.list())
    loaded.value = true
    failed.value = false
  } catch (e) {
    failed.value = true
    error.value = getErrorMessage(e)
  }
}

const listOf = (response) => {
  const list = response?.data?.data ?? response?.data ?? response
  return Array.isArray(list) ? list : []
}

let nextKey = 0
const blankExtra = (extra) => ({ key: ++nextKey, name: extra?.name ?? '', price: extra?.price ?? null, unit: extra?.unit ?? '' })

function edit(service) {
  error.value = ''
  const covered = { covers: service?.covered?.quantity ?? null, coversUnit: service?.covered?.unit ?? 'HOUR', extraPrice: service?.covered?.extraPrice ?? null }
  const extras = (service?.extras ?? []).map(blankExtra)
  const work = { minutes: null, setup: null, teardown: null, travel: null, changeDays: null, ...service?.work, resources: [...(service?.work?.resources ?? [])] }
  form.value = service ? { ...service, ...covered, extras, work } : {
    ...covered, extras, work,
    name: '', basis: 'FIXED', price: null, pricePublic: true, internalPrice: null,
    currency: services.value.find((one) => one.currency)?.currency ?? 'MKD', minimum: null, duration: '', included: '',
  }
}

/** An emptied number box holds '' and would be refused. */
const number = (value) => (typeof value === 'number' ? value : null)

async function save() {
  const { id, name, basis, currency, duration, included } = form.value
  const body = {
    name: name.trim(), basis, currency, duration, included,
    price: basis === 'AGREEMENT' ? null : number(form.value.price),
    pricePublic: basis !== 'AGREEMENT' && form.value.pricePublic,
    internalPrice: number(form.value.internalPrice), minimum: number(form.value.minimum),
    covered: basis === 'FIXED' && number(form.value.covers)
      ? { quantity: form.value.covers, unit: form.value.coversUnit, extraPrice: number(form.value.extraPrice) } : null,
    work: { ...Object.fromEntries(['minutes', 'setup', 'teardown', 'travel', 'changeDays'].map((field) => [field, number(form.value.work[field])])), resources: form.value.work.resources },
    extras: form.value.extras.map((extra) => ({ name: extra.name.trim(), price: extra.price, unit: extra.unit?.trim() || null })),
  }
  if (await run(() => (id ? vendorServicesService.change(id, body) : vendorServicesService.add(body)))) form.value = null
}

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    services.value = listOf(await action())
    emit('changed')
    return true
  } catch (e) {
    error.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.services-editor { padding: 18px 18px 0; }
.help { margin: 0; font-size: 13px; color: var(--ink-3); }
.list { list-style: none; margin: 12px 0; padding: 0; }
.list li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.list li > :first-child { min-width: 0; overflow-wrap: anywhere; }
.tools button:disabled { opacity: 0.5; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; }
.form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; padding: 14px; border: 1px solid var(--line); border-radius: 10px; }
.whole-row { grid-column: 1 / -1; }
.field span { display: block; margin-bottom: 5px; font-size: 12.5px; font-weight: 600; color: var(--ink-3); }
.field input, .field select, .field textarea { box-sizing: border-box; width: 100%; min-height: 40px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.group { margin: 0; padding: 0; border: 0; }
.group legend { margin-bottom: 8px; padding: 0; font-size: 14px; font-weight: 600; }
.triple { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); align-items: end; gap: 10px; margin-bottom: 10px; }
.form .price-public { display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 8px; font-size: 14px; }
.performers { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; font-size: 14px; }
.performers > span { flex-basis: 100%; font-size: 12.5px; font-weight: 600; color: var(--ink-3); }
.form .performers label { display: flex; flex-direction: row; align-items: center; gap: 6px; min-height: 40px; }
.archived { margin-top: 14px; }
.error { color: var(--rose-ink); }
@media (max-width: 640px) { .form { grid-template-columns: 1fr; } }
</style>
