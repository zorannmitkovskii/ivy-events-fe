<template>
  <section class="card" aria-labelledby="reach-title" data-testid="profile-reach">
    <h3 id="reach-title">{{ t('profileReach.title') }}</h3>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-else-if="seen">
      <p v-if="!seen.listed" class="lede" data-testid="reach-hidden">{{ t('profileReach.notPublic') }}</p>
      <p v-else-if="!seen.directoryOpen" class="lede" data-testid="reach-hidden">{{ t('profileReach.directoryHidden') }}</p>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">{{ t('profileReach.from') }}</th><th v-for="step in STEPS" :key="step" scope="col">{{ t(`profileReach.step.${step}`) }}</th></tr></thead>
          <tbody>
            <tr v-for="line in seen.lines" :key="line.from ?? 'before'">
              <th scope="row">{{ t(`profileReach.source.${line.from ?? 'before'}`) }}</th>
              <td v-for="step in STEPS" :key="step">{{ line[step] ?? t('profileReach.unavailable') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="seen.from <= start" class="lede">{{ t('profileReach.since', { day: formatDay(start, locale) }) }}</p>
      <p class="lede">{{ t('profileReach.note') }}</p>
    </template>
  </section>
</template>

<script setup>
/** What the public profile brings (VD-75). Not measured is said so, never shown as zero. */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { vendorNumbersService } from '@/services/vendorNumbers.service'
import { formatDay } from '@/utils/agencyFormat.js'
import { skopjeDay } from '@/utils/skopjeDay'

const STEPS = ['views', 'forms', 'requests', 'agreed']
const props = defineProps({ from: { type: String, required: true }, to: { type: String, required: true } })
const { t, locale } = useI18n()
const seen = ref(null)
const error = ref('')
const start = computed(() => skopjeDay(new Date(seen.value.measuredSince)))

watch(() => [props.from, props.to], async ([from, to]) => {
  try {
    const found = await vendorNumbersService.reach(from, to)
    if (from !== props.from || to !== props.to) return
    seen.value = found
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}, { immediate: true })
</script>

<style scoped src="../../agency/agency-panels.css"></style>
<style scoped src="./numbers.css"></style>
