<template>
  <BaseModal :open="!!partner" :title="t('partnerPrices.title', { name: partner?.agencyName })" @close="$emit('close')">
    <p class="hint">{{ t('partnerPrices.hint') }}</p>
    <p v-if="loaded && !rows.length">{{ t('partnerPrices.noServices') }}</p>
    <form id="partner-prices" class="prices" novalidate @submit.prevent="save">
      <fieldset v-for="row in rows" :key="row.serviceId" class="price" data-testid="partner-price">
        <legend>{{ row.name }}</legend>
        <p class="public">{{ row.publicPrice == null ? t('partnerPrices.noPublic') : t('partnerPrices.public', { price: formatMoney(row.publicPrice, row.publicCurrency, locale) }) }}{{ row.unit ? ` ${row.unit}` : '' }}<b v-if="row.state === 'EXPIRED'" class="expired">{{ t('vendorPrices.state.EXPIRED') }}</b></p>
        <label><span>{{ t('partnerPrices.price') }}</span><input v-model="row.price" class="input" type="number" min="0.01" step="0.01" inputmode="decimal" :data-testid="`partner-price-${row.serviceId}`" /></label>
        <template v-if="row.price !== ''">
          <label><span>{{ t('vendorPrices.currency') }}</span><select v-model="row.currency" class="input"><option>MKD</option><option>EUR</option></select></label>
          <label><span>{{ t('vendorPrices.minimum') }}</span><input v-model="row.minimum" class="input" type="number" min="1" step="1" inputmode="numeric" /></label>
          <label><span>{{ t('vendorPrices.from') }}</span><input v-model="row.validFrom" class="input" type="date" /></label>
          <label><span>{{ t('vendorPrices.until') }}</span><input v-model="row.validUntil" class="input" type="date" /></label>
          <label class="long"><span>{{ t('partnerPrices.terms') }}</span><textarea v-model.trim="row.terms" class="input" rows="2" maxlength="2000"></textarea></label>
        </template>
      </fieldset>
    </form>
    <p v-if="problem" class="err" role="alert">{{ problem }}</p>
    <template #footer>
      <button type="button" class="dialog-btn" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" form="partner-prices" class="dialog-btn dialog-btn--main" :disabled="busy || !loaded" data-testid="partner-prices-save">{{ t('common.save') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** What one agency is charged. An empty price means the public one holds for it too (VD-47). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { getErrorMessage } from '@/services/apiError'
import { vendorAgenciesService } from '@/services/vendorAgencies.service'
import { vendorServicesService } from '@/services/vendorServices.service'
import { unwrap } from '@/services/vendorWorkspace.service'
import { formatMoney } from '@/utils/agencyFormat'

const props = defineProps({ partner: { type: Object, default: null } })
const emit = defineEmits(['close'])
const { t, te, locale } = useI18n()
const rows = ref([])
const loaded = ref(false)
const busy = ref(false)
const problem = ref('')

watch(() => props.partner, async (partner) => {
  rows.value = []
  loaded.value = false
  problem.value = ''
  if (!partner) return
  try {
    const [services, mine] = await Promise.all([vendorServicesService.priceList(), vendorAgenciesService.prices(partner.id)])
    if (props.partner?.id !== partner.id) return
    rows.value = (unwrap(services) || []).map((service) => {
      const own = mine.find((price) => price.serviceId === service.id)
      return { serviceId: service.id, name: service.name, publicPrice: service.price, publicCurrency: service.currency, state: own?.state,
        unit: te(`vendorServices.per.${service.basis}`) ? t(`vendorServices.per.${service.basis}`) : '',
        price: own?.price ?? '', currency: own?.currency || service.currency || 'MKD', minimum: own?.minimum ?? '', validFrom: own?.validFrom || '', validUntil: own?.validUntil || '', terms: own?.terms || '' }
    })
    loaded.value = true
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  }
}, { immediate: true })

async function save() {
  if (busy.value) return
  const written = rows.value.filter((row) => row.price !== '')
  problem.value = written.some((row) => !(Number(row.price) > 0)) ? t('partnerPrices.bad')
    : written.some((row) => row.validFrom && row.validUntil && row.validUntil < row.validFrom) ? t('vendorPrices.badPeriod') : ''
  if (problem.value) return
  busy.value = true
  try {
    await vendorAgenciesService.savePrices(props.partner.id, written.map((row) => ({ serviceId: row.serviceId, price: Number(row.price), currency: row.currency,
      minimum: row.minimum ? Number(row.minimum) : null, validFrom: row.validFrom || null, validUntil: row.validUntil || null, terms: row.terms || null })))
    emit('close')
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.hint, .public { margin: 0; font-weight: 400; color: var(--ink-2); font-size: 14px; }
.prices { display: grid; gap: 14px; margin-top: 12px; }
.price { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; }
.price legend { width: auto; padding: 0 6px; font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
.price label { display: grid; gap: 4px; font-size: 14px; font-weight: 400; }
.public, .long { grid-column: 1 / -1; }
.expired { margin-left: 8px; color: var(--rose-ink); }
.input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.err { margin: 12px 0 0; color: var(--rose-ink); }
</style>
