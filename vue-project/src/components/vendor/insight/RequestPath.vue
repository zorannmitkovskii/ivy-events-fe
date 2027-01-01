<template>
  <section class="card" aria-labelledby="path-title" data-testid="request-path">
    <div class="path__head">
      <h3 id="path-title">{{ t('requestPath.title') }}</h3>
      <label>{{ t('requestPath.by') }}
        <select v-model="by"><option v-for="one in ['RECEIVED', 'REALISED']" :key="one" :value="one">{{ t(`requestPath.byDay.${one}`) }}</option></select>
      </label>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-else-if="seen">
      <ol class="path">
        <li><small>{{ t('requestPath.requests') }}</small><RouterLink :to="{ name: 'vendor.inbox' }"><strong>{{ seen.all.requests }}</strong></RouterLink></li>
        <li><small>{{ t('requestPath.offered') }}</small><strong>{{ seen.all.offered }}</strong></li>
        <li><small>{{ t('requestPath.agreed') }}</small><strong>{{ seen.all.agreed }}</strong></li>
        <li><small>{{ t('requestPath.percent') }}</small><strong data-testid="path-percent">{{ percentText(seen.all) }}</strong></li>
        <li><small>{{ t('requestPath.firstAnswer') }}</small><strong>{{ waitText }}</strong></li>
      </ol>
      <div v-if="used.length" class="scroll">
        <table>
          <thead><tr><th scope="col">{{ t('requestPath.source') }}</th><th scope="col">{{ t('requestPath.requests') }}</th><th scope="col">{{ t('requestPath.offered') }}</th><th scope="col">{{ t('requestPath.agreed') }}</th><th scope="col">{{ t('requestPath.percent') }}</th></tr></thead>
          <tbody>
            <tr v-for="one in used" :key="one.source">
              <th scope="row"><RouterLink :to="{ name: 'vendor.inbox', query: { source: one.source } }">{{ t(`vendorWork.source.${one.source}`) }}</RouterLink></th>
              <td>{{ one.requests }}</td><td>{{ one.offered }}</td><td>{{ one.agreed }}</td><td>{{ percentText(one) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="seen.byHand" class="lede">{{ t('requestPath.byHand', { n: seen.byHand }) }}</p>
      <p class="lede">{{ t('requestPath.note') }}</p>
    </template>
  </section>
</template>

<script setup>
/** How requests became confirmed terms (VD-63); "no data" and zero are two different things. */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { vendorNumbersService } from '@/services/vendorNumbers.service'

const props = defineProps({ from: { type: String, required: true }, to: { type: String, required: true } })
const { t } = useI18n()
const by = ref('RECEIVED')
const seen = ref(null)
const error = ref('')

const used = computed(() => seen.value.bySource.filter((one) => one.requests))
const percentText = (one) => (one.percent == null ? t('vendorWork.insights.noData') : `${one.percent}%`)
const waitText = computed(() => {
  const minutes = seen.value.firstAnswerMinutes
  if (minutes == null) return t('vendorWork.insights.noData')
  return minutes < 120 ? t('requestPath.minutes', { n: minutes }) : t('requestPath.hours', { n: Math.round(minutes / 60) })
})

watch(() => [props.from, props.to, by.value], async ([from, to, how]) => {
  try {
    const found = await vendorNumbersService.path(from, to, how)
    if (from !== props.from || to !== props.to || how !== by.value) return
    seen.value = found
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}, { immediate: true })
</script>

<style scoped src="../../agency/agency-panels.css"></style>
<style scoped src="./numbers.css"></style>
<style scoped>
.path { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; margin: 14px 0; padding: 0; list-style: none; }
.path li { display: grid; align-content: start; gap: 2px; }
.path small { color: var(--ink-3); font-size: 13px; }
.path strong { font-size: 22px; }
.path a { color: inherit; }
.path__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
</style>
