<template>
  <section class="panel" data-testid="flow-panel">
    <h3>{{ t('flowWatch.title') }}</h3>
    <p class="explain">{{ t('flowWatch.explain') }}</p>

    <p v-if="error" class="error" role="alert">
      {{ error }}
      <button type="button" @click="load">{{ t('directory.retry') }}</button>
    </p>
    <p v-else-if="!data" class="explain" role="status">{{ t('common.loading') }}</p>

    <template v-else>
      <p class="explain">{{ t('flowWatch.window', { days: data.days, version: data.version }) }}</p>
      <dl class="figures">
        <div><dt>{{ t('flowWatch.created') }}</dt><dd>{{ data.eventsCreated }}</dd></div>
        <div><dt>{{ t('flowWatch.imported') }}</dt><dd>{{ data.importsDone }}</dd></div>
        <div v-for="step in STEPS" :key="step" :class="{ broken: of(step).faults }" :data-testid="`flow-${step}`">
          <dt>{{ t(`flowWatch.step.${step}`) }}</dt>
          <dd>{{ of(step).problems }}</dd>
          <dd class="note">{{ t('flowWatch.faults', { n: of(step).faults }) }}</dd>
        </div>
      </dl>

      <h4>{{ t('flowWatch.overQuota') }}</h4>
      <p v-if="!data.overQuota.length" class="explain">{{ t('flowWatch.overQuotaNone') }}</p>
      <ul v-else class="lines">
        <li v-for="one in data.overQuota" :key="one.orgId">{{ t('flowWatch.overQuotaLine', { name: one.agency || '—', used: one.used, limit: one.limit }) }}</li>
      </ul>

      <h4>{{ t('flowWatch.latest') }}</h4>
      <p v-if="!data.latest.length" class="explain">{{ t('flowWatch.latestNone') }}</p>
      <ul v-else class="lines">
        <li v-for="one in data.latest" :key="`${one.reference}-${one.occurredAt}`" data-testid="flow-problem">
          <b>{{ one.reference }}</b> · {{ t(`flowWatch.step.${one.step}`) }}
          <small>{{ [one.code, one.status, one.version, one.agency, momentText(one.occurredAt, locale)].filter(Boolean).join(' · ') }}</small>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup>
/**
 * How planning without an invitation is going (AG-129): what succeeded, what
 * failed at which step and version, and which agency is over its package.
 * The reference is the one the person saw; nothing private is kept with it.
 */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { flowService } from '@/services/flow.service'
import { getErrorMessage } from '@/services/apiError'

const STEPS = ['EVENT_CREATE', 'PLANNING_ACTIVATE', 'GUEST_IMPORT', 'SIGN_IN_RETURN']

const { t, locale } = useI18n()
const data = ref(null)
const error = ref('')
const of = (step) => data.value.steps.find((one) => one.step === step) ?? { problems: 0, faults: 0 }

async function load() {
  error.value = ''
  try {
    const answer = await flowService.overview()
    data.value = answer?.data?.data ?? answer?.data ?? answer
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
onMounted(load)
</script>

<style scoped>
.panel { margin-bottom: 18px; padding: 20px; border: 1px solid var(--line); border-radius: 14px; background: var(--card); }
.panel h3 { margin: 0 0 12px; font-size: 16px; font-weight: 700; }
.panel h4 { margin: 18px 0 6px; font-size: 14px; font-weight: 700; }
.explain { margin: 0 0 14px; color: var(--ink-3); font-size: 13px; }
.figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 0; }
.figures > div { padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; }
.figures dt { color: var(--ink-3); font-size: 12.5px; }
.figures dd { margin: 4px 0 0; font-size: 22px; font-weight: 600; }
.figures .note { font-size: 12.5px; font-weight: 400; color: var(--ink-3); }
.broken dd { color: var(--error); }
.lines { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; font-size: 13.5px; }
.lines li { overflow-wrap: anywhere; }
.lines small { display: block; color: var(--ink-3); font-size: 12.5px; }
.error { color: var(--error); font-size: 13px; }
.error button { min-height: 44px; border: 0; background: none; color: var(--brand); font: inherit; cursor: pointer; }
</style>
