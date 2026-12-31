<template>
  <section v-if="services.length" class="picker" data-testid="service-picker">
    <label class="fld"><span>{{ t('servicePackage.fromList') }}</span>
      <select v-model="chosenId" data-testid="pick-service">
        <option value="">{{ t('servicePackage.pick') }}</option>
        <option v-for="service in services" :key="service.id" :value="service.id">{{ service.name }}</option>
      </select>
    </label>
    <template v-if="chosen">
      <div class="pair">
        <label v-if="unit" class="fld"><span>{{ t(`servicePackage.unitOf.${unit}`) }}</span><input v-model.number="quantity" type="number" min="0.01" step="any" data-testid="pick-quantity"></label>
        <label v-for="extra in chosen.extras" :key="extra.name" class="fld"><span>{{ extra.name }}<template v-if="extra.unit"> ({{ extra.unit }})</template></span>
          <input v-model.number="added[extra.name]" type="number" min="0" step="any" placeholder="0" :data-testid="`pick-${extra.name}`"></label>
        <label class="fld"><span>{{ t('vendorWork.inbox.date') }}</span><input v-model="day" type="date" data-testid="pick-day"></label>
        <label class="fld"><span>{{ t('servicePackage.city') }}</span><input v-model.trim="city" maxlength="120" data-testid="pick-city"></label>
      </div>
      <p v-if="chosen.covered" class="quiet">{{ t(`servicePackage.covered.${chosen.covered.unit}`, { n: chosen.covered.quantity }) }}</p>
      <div v-if="priced" class="sum" data-testid="picked-price" role="status">
        <ul>
          <li v-for="(line, index) in priced.lines" :key="index"><span>{{ nameOf(line) }}<template v-if="Number(line.quantity) !== 1"> × {{ Number(line.quantity) }}</template></span><b>{{ money(line.quantity * line.unitPrice) }}</b></li>
          <li v-if="priced.travel != null"><span>{{ t('deals.travel') }}</span><b>{{ money(priced.travel) }}</b></li>
          <li v-if="priced.total != null" class="sum__all"><span>{{ t('servicePackage.total') }}</span><b>{{ money(priced.total) }}</b></li>
        </ul>
        <p v-for="rule in priced.used" :key="rule.id" class="quiet" data-testid="used-rule">{{ t('servicePackage.because', { name: rule.name, when: whenOf(rule) }) }}</p>
        <p v-for="one in priced.byHand" :key="one" class="warn" data-testid="by-hand">{{ t(`servicePackage.byHand.${one}`) }}</p>
      </div>
      <p v-if="error" class="failed" role="alert">{{ error }}</p>
      <button type="button" class="deal-btn" :disabled="!priced || asking" data-testid="use-price" @click="use">{{ t('servicePackage.use') }}</button>
    </template>
  </section>
</template>

<script setup>
/**
 * Lines for an offer out of the vendor's own price list (VD-36, VD-37). The sums and the rules
 * are the server's; what lands in the offer is a copy that can be changed freely.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRuleWords } from '@/composables/useRuleWords'
import { getErrorMessage } from '@/services/apiError'
import { unwrap } from '@/services/vendorWorkspace.service'
import { vendorServicesService } from '@/services/vendorServices.service'
import { formatMoney } from '@/utils/agencyFormat.js'

/** @prop job what the request already says: { day, city, guests } */
const props = defineProps({ job: { type: Object, default: () => ({}) } })
const emit = defineEmits(['use'])

const { t, locale } = useI18n()
const { whenOf } = useRuleWords()
const services = ref([])
const chosenId = ref('')
const quantity = ref('')
const COUNTED = ['HOUR', 'PERSON', 'PORTION', 'KILOGRAM', 'PIECE']
const added = reactive({})
const day = ref('')
const city = ref('')
const priced = ref(null)
const asking = ref(false)
const error = ref('')

const chosen = computed(() => services.value.find((service) => service.id === chosenId.value))
/** What is counted, when anything is. */
const unit = computed(() => chosen.value?.covered?.unit ?? (COUNTED.includes(chosen.value?.basis) ? chosen.value.basis : ''))
const money = (value) => formatMoney(value, priced.value.currency, locale.value)
const nameOf = (line) => (line.kind === 'MORE' ? t(`servicePackage.moreOf.${line.unit}`, { name: line.name })
  : line.kind === 'MINIMUM' ? t('servicePackage.toMinimum') : line.name)
const unitName = (value) => (COUNTED.includes(value) ? t(`servicePackage.oneOf.${value}`) : value || '')

onMounted(async () => {
  try {
    const list = unwrap(await vendorServicesService.priceList())
    services.value = Array.isArray(list) ? list : []
  } catch {
    // The offer can still be written by hand.
  }
})

watch(chosenId, () => {
  Object.keys(added).forEach((name) => delete added[name])
  quantity.value = ['PERSON', 'PORTION'].includes(unit.value) && props.job.guests ? props.job.guests : (chosen.value?.covered?.quantity ?? 1)
  day.value = props.job.day || ''
  city.value = props.job.city || ''
})

let turn = 0
let waiting
watch([chosenId, quantity, day, city, added], () => {
  priced.value = null
  clearTimeout(waiting)
  if (chosen.value) waiting = setTimeout(ask, 250)
})

async function ask() {
  const mine = ++turn
  asking.value = true
  error.value = ''
  try {
    const found = unwrap(await vendorServicesService.price(chosenId.value, {
      quantity: unit.value && Number(quantity.value) > 0 ? Number(quantity.value) : null,
      extras: Object.entries(added).filter(([, n]) => Number(n) > 0).map(([name, n]) => ({ name, quantity: Number(n) })),
      day: day.value || null,
      city: city.value || null,
    }))
    if (mine === turn) priced.value = found
  } catch (failure) {
    if (mine === turn) error.value = getErrorMessage(failure)
  } finally {
    if (mine === turn) asking.value = false
  }
}

function use() {
  const { lines, currency, travel, byHand } = priced.value
  const items = lines.map((line) => ({ description: nameOf(line), quantity: Number(line.quantity), unit: unitName(line.unit), unitPrice: Number(line.unitPrice) }))
  // What has no price yet goes in without one, so the offer cannot be sent before it is written.
  const service = chosen.value
  if (byHand.includes('PRICE')) items.unshift({ description: service.name, quantity: service.covered || !unit.value ? 1 : Number(quantity.value), unit: service.covered ? '' : unitName(unit.value), unitPrice: '' })
  if (byHand.includes('MORE')) items.push({ description: t(`servicePackage.moreOf.${unit.value}`, { name: service.name }), quantity: quantity.value - service.covered.quantity, unit: unitName(unit.value), unitPrice: '' })
  emit('use', { items, currency, travel, travelByHand: byHand.includes('TRAVEL') })
  chosenId.value = ''
}
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.picker { display: grid; gap: 10px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--mist-2); }
.fld { display: grid; gap: 4px; font-size: 14px; }
.fld input, .fld select { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; align-items: end; }
.sum ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.sum li { display: flex; justify-content: space-between; gap: 12px; overflow-wrap: anywhere; }
.sum b { white-space: nowrap; }
.sum__all { padding-top: 6px; border-top: 1px solid var(--line); }
.picker p { margin: 6px 0 0; }
.quiet { color: var(--ink-2); font-size: 14px; }
.warn, .failed { color: var(--rose-ink); font-size: 14px; }
</style>
