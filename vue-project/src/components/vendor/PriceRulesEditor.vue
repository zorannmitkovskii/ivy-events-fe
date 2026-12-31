<template>
  <section class="rules" aria-labelledby="price-rules-title" data-testid="price-rules">
    <h3 id="price-rules-title">{{ t('priceRules.title') }}</h3>
    <p class="help">{{ t('priceRules.help') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="failed"><button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button></p>

    <ul class="list">
      <li v-for="{ rule, clashes } in listed" :key="rule.id" data-testid="price-rule">
        <div>
          <strong>{{ rule.name }}</strong> <span class="state">{{ t(rule.published ? 'priceRules.inForce' : 'priceRules.draft') }}</span>
          <p class="help">{{ [whatOf(rule), whenOf(rule), rule.priority && t('priceRules.priorityIs', { n: rule.priority })].filter(Boolean).join(' · ') }}</p>
          <p v-if="clashes.length" class="error" data-testid="rule-clash">{{ t('priceRules.clash', { names: clashes.join(', ') }) }}</p>
        </div>
        <div class="tools">
          <button type="button" class="btn btn-ghost btn-sm" @click="edit(rule)">{{ t('vendorServices.edit') }}</button>
          <button v-if="rule.published" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => priceRulesService.publish(rule.id, false))">{{ t('priceRules.stop') }}</button>
          <button v-else type="button" class="btn btn-primary btn-sm" :disabled="busy || clashes.length > 0" data-testid="publish-rule" @click="run(() => priceRulesService.publish(rule.id))">{{ t('priceRules.publish') }}</button>
          <button v-if="!rule.published" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => priceRulesService.remove(rule.id))">{{ t('common.remove') }}</button>
        </div>
      </li>
    </ul>

    <form v-if="form" class="form" data-testid="rule-form" @submit.prevent="save">
      <label class="field"><span>{{ t('priceRules.kind') }}</span>
        <select v-model="form.kind" data-testid="rule-kind"><option v-for="kind in kinds" :key="kind" :value="kind">{{ t(`priceRules.kindOf.${kind}`) }}</option></select></label>
      <label class="field"><span>{{ t('priceRules.name') }} *</span><input v-model="form.name" required maxlength="120" :placeholder="t('priceRules.nameHint')" data-testid="rule-name" /></label>
      <label v-if="form.kind === 'PRICE'" class="field"><span>{{ t('priceRules.service') }} *</span>
        <select v-model="form.serviceId" required><option v-for="service in services" :key="service.id" :value="service.id">{{ service.name }}</option></select></label>
      <label class="field"><span>{{ t(`priceRules.amount.${form.kind}`) }} *</span><input v-model.number="form.amount" type="number" required :min="form.kind === 'PRICE' ? 0.01 : 0" step="0.01" data-testid="rule-amount" /></label>
      <label v-if="form.kind !== 'PRICE'" class="field"><span>{{ t('vendorPortal.currency') }}</span><select v-model="form.currency"><option>MKD</option><option>EUR</option></select></label>
      <label class="field"><span>{{ t('priceRules.from') }}</span><input v-model="form.from" type="date" data-testid="rule-from" /></label>
      <label class="field"><span>{{ t('priceRules.to') }}</span><input v-model="form.to" type="date" :min="form.from" data-testid="rule-to" /></label>
      <fieldset class="whole-row days"><legend>{{ t('priceRules.weekdays') }}</legend>
        <label v-for="day in 7" :key="day"><input v-model="form.weekdays" type="checkbox" :value="day" /> {{ dayName(day) }}</label></fieldset>
      <div class="field whole-row"><label class="field-name" for="rule-places">{{ t('priceRules.places') }}{{ form.kind === 'TRAVEL' ? ' *' : '' }}</label>
        <RegionInput v-model="form.places" input-id="rule-places" /></div>
      <label class="field"><span>{{ t('priceRules.priority') }}</span><input v-model.number="form.priority" type="number" min="0" max="100" /><small class="help">{{ t('priceRules.priorityHint') }}</small></label>
      <div class="tools whole-row">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy" data-testid="save-rule">{{ t('priceRules.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="form = null">{{ t('vendorPortal.cancel') }}</button>
      </div>
    </form>
    <button v-else-if="loaded" type="button" class="btn btn-ghost btn-sm" data-testid="add-rule" @click="edit()">+ {{ t('priceRules.add') }}</button>
  </section>
</template>

<script setup>
/** Season, place and least order (VD-37). A draft is used by nothing until it is published. */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import RegionInput from '@/components/vendor/RegionInput.vue'
import { useRuleWords } from '@/composables/useRuleWords'
import { getErrorMessage } from '@/services/apiError'
import { priceRulesService, RULE_KINDS } from '@/services/priceRules.service'
import { unwrap } from '@/services/vendorWorkspace.service'
import { formatMoney } from '@/utils/agencyFormat.js'

const props = defineProps({ services: { type: Array, required: true } })
const { t, locale } = useI18n()
const { dayName, whenOf } = useRuleWords()

const listed = ref([])
const loaded = ref(false)
const failed = ref(false)
const busy = ref(false)
const error = ref('')
const form = ref(null)

const kinds = computed(() => RULE_KINDS.filter((kind) => kind !== 'PRICE' || props.services.length))
const whatOf = (rule) => [
  rule.kind === 'PRICE' ? props.services.find((service) => service.id === rule.serviceId)?.name : t(`priceRules.kindOf.${rule.kind}`),
  formatMoney(rule.amount, rule.currency, locale.value),
].filter(Boolean).join(': ')

onMounted(load)

async function load() {
  error.value = ''
  try {
    take(await priceRulesService.list())
    loaded.value = true
    failed.value = false
  } catch (failure) {
    failed.value = true
    error.value = getErrorMessage(failure)
  }
}

function take(response) {
  const list = unwrap(response)
  listed.value = Array.isArray(list) ? list : []
}

function edit(rule) {
  error.value = ''
  form.value = rule
    ? { ...rule, from: rule.from || '', to: rule.to || '', weekdays: [...rule.weekdays], places: rule.places.join(', ') }
    : { kind: kinds.value[0], serviceId: props.services[0]?.id, name: '', from: '', to: '', weekdays: [], places: '', amount: null, currency: props.services[0]?.currency ?? 'MKD', priority: 0 }
}

async function save() {
  const { id, kind, serviceId, name, from, to, weekdays, places, amount, currency, priority } = form.value
  const body = {
    kind, name: name.trim(), from: from || null, to: to || null, weekdays, amount, currency, priority: Number(priority) || 0,
    serviceId: kind === 'PRICE' ? serviceId : null,
    places: places.split(',').map((place) => place.trim()).filter(Boolean),
  }
  if (await run(() => (id ? priceRulesService.change(id, body) : priceRulesService.add(body)))) form.value = null
}

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    take(await action())
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure, { 409: t('priceRules.refused') })
    return false
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.rules { margin-top: 22px; padding-top: 16px; border-top: 1px solid var(--line); }
.rules h3 { margin: 0 0 6px; font-size: 18px; }
.help { margin: 0; font-size: 13px; color: var(--ink-3); }
.state { color: var(--ink-3); font-size: 13px; }
.list { margin: 12px 0; padding: 0; list-style: none; }
.list li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.list li > :first-child { min-width: 0; overflow-wrap: anywhere; }
.tools button:disabled { opacity: 0.5; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; }
.form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; padding: 14px; border: 1px solid var(--line); border-radius: 10px; }
.whole-row { grid-column: 1 / -1; }
.field > span, .field-name, .days legend { display: block; margin-bottom: 5px; font-size: 12.5px; font-weight: 600; color: var(--ink-3); }
.field > input, .field > select { box-sizing: border-box; width: 100%; min-height: 40px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.days { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0; border: 0; }
.form .days label { display: flex; flex-direction: row; align-items: center; gap: 6px; min-height: 40px; }
.error { margin: 4px 0 0; color: var(--rose-ink); font-size: 14px; }
@media (max-width: 640px) { .form { grid-template-columns: 1fr; } }
</style>
