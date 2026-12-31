<template>
  <BaseModal :open="!!vendor" :title="t('vendorPrices.title', { name: vendor?.name })" @close="$emit('close')">
    <p class="hint">{{ t('vendorPrices.private') }}</p>
    <p v-if="failed" role="alert">{{ t('vendorPrices.failed') }} <button type="button" class="link" @click="load">{{ t('directory.retry') }}</button></p>
    <ul v-else-if="prices.length" class="prices">
      <li v-for="price in prices" :key="price.id" :class="{ old: price.state === 'EXPIRED' }" data-testid="vendor-price">
        <div class="what">
          <b>{{ price.service }}</b>
          <span v-if="price.price != null">{{ money(price) }} {{ t(`vendorPrices.per.${price.unit}`) }}</span>
          <strong v-if="price.state !== 'VALID'" class="state">{{ t(`vendorPrices.state.${price.state}`) }}</strong>
          <small>{{ details(price) }}</small>
          <small v-if="price.cancellationTerms" class="terms">{{ t('vendorPrices.cancellation') }}: {{ price.cancellationTerms }}</small>
        </div>
        <div v-if="mayChange" class="do">
          <button type="button" class="link" :disabled="busy" @click="edit(price)">{{ t('ownVendors.edit') }}</button>
          <button type="button" class="link" :disabled="busy" :aria-label="`${t('common.delete')}: ${price.service}`" @click="remove(price)">{{ t('common.delete') }}</button>
        </div>
      </li>
    </ul>
    <p v-else-if="loaded">{{ t('vendorPrices.none') }}</p>

    <section v-if="partner.length && !formOpen" class="partner" aria-labelledby="partner-list">
      <h3 id="partner-list">{{ t('partnerPrices.fromVendor') }}</h3>
      <ul class="prices">
        <li v-for="price in partner" :key="price.id" data-testid="partner-offered">
          <div class="what">
            <b>{{ price.service }}</b>
            <span v-if="price.price != null">{{ money(price) }} {{ t(`vendorPrices.per.${unitOf(price)}`) }}</span>
            <strong v-if="price.state !== 'VALID'" class="state">{{ t(`vendorPrices.state.${price.state}`) }}</strong>
            <small>{{ details(price) }}</small>
            <small v-if="price.terms" class="terms">{{ price.terms }}</small>
          </div>
          <div v-if="mayChange && price.state !== 'EXPIRED'" class="do"><button type="button" class="link" data-testid="partner-copy" @click="copy(price)">{{ t('partnerPrices.copy') }}</button></div>
        </li>
      </ul>
    </section>

    <form v-if="mayChange && formOpen" id="vendor-price" class="form" novalidate @submit.prevent="save">
      <label class="wide"><span>{{ t('vendorPrices.service') }} *</span><input id="price-service" v-model.trim="form.service" class="input" type="text" maxlength="160" /></label>
      <label><span>{{ t('vendorPrices.price') }} *</span><input id="price-price" v-model="form.price" class="input" type="number" min="0" step="0.01" inputmode="decimal" /></label>
      <label><span>{{ t('vendorPrices.currency') }}</span><select v-model="form.currency" class="input"><option>MKD</option><option>EUR</option></select></label>
      <label><span>{{ t('vendorPrices.unit') }}</span><select id="price-unit" v-model="form.unit" class="input"><option v-for="unit in ['PACKAGE', 'PERSON', 'HOUR', 'PIECE']" :key="unit" :value="unit">{{ t(`vendorPrices.per.${unit}`) }}</option></select></label>
      <label><span>{{ t('vendorPrices.minimum') }}</span><input id="price-minimum" v-model="form.minimum" class="input" type="number" min="1" step="1" inputmode="numeric" /></label>
      <label><span>{{ t('vendorPrices.from') }}</span><DateInput v-model="form.validFrom" input-class="input" /></label>
      <label><span>{{ t('vendorPrices.until') }}</span><DateInput v-model="form.validUntil" input-class="input" /></label>
      <label class="wide"><span>{{ t('vendorPrices.cancellation') }}</span><textarea v-model.trim="form.cancellationTerms" class="input" rows="2" maxlength="2000"></textarea></label>
    </form>
    <p v-if="problem" class="err" role="alert">{{ problem }}</p>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="formOpen ? (formOpen = false) : $emit('close')">{{ t(formOpen ? 'common.cancel' : 'common.close') }}</ButtonMain>
      <ButtonMain v-if="mayChange && formOpen" variant="main" type="submit" form="vendor-price" :loading="busy">{{ t('common.save') }}</ButtonMain>
      <ButtonMain v-else-if="mayChange" variant="main" type="button" data-testid="price-add" @click="edit(null)">{{ t('vendorPrices.add') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** What one vendor charges this agency. An event keeps the terms it was agreed on (AG-84). */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { dayText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { getErrorMessage } from '@/services/apiError'
import { formatMoney } from '@/utils/agencyFormat'

const props = defineProps({ vendor: { type: Object, default: null }, mayChange: Boolean })
defineEmits(['close'])
const { t, locale } = useI18n()

const EMPTY = { service: '', price: '', currency: 'MKD', unit: 'PACKAGE', minimum: '', validFrom: '', validUntil: '', cancellationTerms: '' }
const form = reactive({ ...EMPTY })
const prices = ref([])
const partner = ref([])
const loaded = ref(false)
const failed = ref(false)
const formOpen = ref(false)
const editing = ref(null)
const busy = ref(false)
const problem = ref('')

const money = (price) => formatMoney(price.price, price.currency, locale.value)
const details = (price) => [
  price.minimum && t('vendorPrices.atLeast', { n: price.minimum }),
  price.validFrom && t('vendorPrices.validFrom', { date: dayText(price.validFrom, locale.value) }),
  price.validUntil && t('vendorPrices.validUntil', { date: dayText(price.validUntil, locale.value) }),
].filter(Boolean).join(' · ')

watch(() => props.vendor, (vendor) => {
  prices.value = []
  partner.value = []
  loaded.value = false
  formOpen.value = false
  problem.value = ''
  if (vendor) load()
}, { immediate: true })

async function load() {
  const id = props.vendor.id
  try {
    const [all, offered] = await Promise.all([agencyVendorsService.prices(), props.vendor.vendorId ? agencyVendorsService.partnerPrices().catch(() => []) : []])
    if (props.vendor?.id !== id) return
    partner.value = offered.filter((price) => price.agencyVendorId === id)
    prices.value = all.filter((price) => price.agencyVendorId === id)
    failed.value = false
    loaded.value = true
  } catch {
    failed.value = true
  }
}

function edit(price) {
  editing.value = price
  for (const key of Object.keys(EMPTY)) form[key] = price?.[key] ?? EMPTY[key]
  problem.value = ''
  formOpen.value = true
}

/** The agency's list knows fewer units than the vendor's. */
const unitOf = (price) => ({ HOUR: 'HOUR', PERSON: 'PERSON', PORTION: 'PERSON', PIECE: 'PIECE', KILOGRAM: 'PIECE' }[price.basis] || 'PACKAGE')

/** Into the agency's own list, through its own form: a later change by the vendor changes nothing here. */
function copy(price) {
  edit(null)
  Object.assign(form, { service: price.basis === 'KILOGRAM' ? `${price.service} (kg)` : price.service, price: price.price, currency: price.currency, unit: unitOf(price), minimum: price.minimum ?? '',
    validFrom: price.validFrom || '', validUntil: price.validUntil || '', cancellationTerms: price.terms || '' })
}

async function run(action) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    await action()
    formOpen.value = false
    await load()
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function save() {
  problem.value = !form.service || form.price === '' || Number(form.price) < 0 ? t('vendorPrices.need')
    : form.validFrom && form.validUntil && form.validUntil < form.validFrom ? t('vendorPrices.badPeriod') : ''
  if (problem.value) return
  const terms = { ...form, price: Number(form.price), minimum: form.minimum ? Number(form.minimum) : null, validFrom: form.validFrom || null, validUntil: form.validUntil || null }
  return run(() => agencyVendorsService.savePrice(props.vendor.id, editing.value?.id, terms))
}

async function remove(price) {
  if (await confirmDialog(t('vendorPrices.confirmRemove', { service: price.service }), { danger: true })) await run(() => agencyVendorsService.removePrice(price.id))
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.partner { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line, #ddd); }
.partner h3 { margin: 0 0 8px; font-size: 16px; }
.hint { margin: 0 0 12px; font-size: 14px; opacity: 0.85; }
.prices { display: grid; margin: 0 0 12px; padding: 0; list-style: none; }
.prices li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; padding: 12px 0; border-top: 1px solid var(--line, #ddd); }
.what { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.what small { font-size: 14px; opacity: 0.85; }
.terms { white-space: pre-line; }
.state { color: var(--rose-ink, #a4312a); font-size: 14px; }
.old b, .old .what > span { opacity: 0.65; }
.do { display: flex; gap: 14px; }
.link { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; font-weight: 600; text-decoration: underline; cursor: pointer; }
.form { padding-top: 12px; border-top: 1px solid var(--line, #ddd); }
.err { margin: 12px 0 0; }
</style>
