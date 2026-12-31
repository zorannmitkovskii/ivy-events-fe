<template>
  <section v-if="broken.length" class="conflicts" data-testid="plan-conflicts">
    <h2>{{ t('resources.conflicts') }}</h2>
    <ul>
      <li v-for="job in broken" :key="job.bookingId">
        <button type="button" @click="$emit('open', job.startsAt)">{{ job.title || t('deals.booking') }} · {{ formatDay(job.startsAt, locale) }}</button>
        <span v-for="(problem, index) in job.problems" :key="index">{{ problemText(problem) }}</span>
      </li>
    </ul>
  </section>
</template>

<script setup>
/** The coming jobs whose people, halls or things do not work out (VD-38). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePlanWords } from '@/composables/usePlanWords'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { unwrap } from '@/services/vendorWorkspace.service'
import { formatDay } from '@/utils/agencyFormat'

defineEmits(['open'])
defineExpose({ load })

const DAYS_AHEAD = 90

const { t, locale } = useI18n()
const { problemText } = usePlanWords()
const broken = ref([])

async function load() {
  const from = new Date()
  const to = new Date(from.getTime() + DAYS_AHEAD * 86400000)
  try {
    const jobs = unwrap(await vendorResourcesService.plans(from.toISOString(), to.toISOString()))
    broken.value = Array.isArray(jobs) ? jobs.filter((job) => job.firm && job.problems.length) : []
  } catch {
    broken.value = []
  }
}
onMounted(load)
</script>

<style scoped>
.conflicts { margin-bottom: 14px; padding: 12px 16px; border-radius: 12px; background: #f7e1df; color: #8c2a24; }
.conflicts h2 { margin: 0; font-size: 16px; color: inherit; }
.conflicts ul { margin: 0; padding: 0; list-style: none; }
.conflicts li { display: grid; padding: 6px 0; font-size: 14px; }
.conflicts button { justify-self: start; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 600; text-align: left; text-decoration: underline; cursor: pointer; }
</style>
