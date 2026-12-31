<template>
  <details class="log" data-testid="decision-log" @toggle="$event.target.open && load()">
    <summary>{{ t('vendorDecisions.title') }}</summary>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="!items">{{ t('common.loading') }}</p>
    <p v-else-if="!items.length">{{ t('vendorDecisions.none') }}</p>
    <ol v-else>
      <li v-for="one in items" :key="one.decidedAt">
        <b>{{ t(`vendorQueue.tabs.${one.decision}`) }}</b> · {{ t('vendorDecisions.version', { n: one.version }) }} · {{ momentText(one.decidedAt, locale) }}
        <small>{{ t('vendorDecisions.by', { name: one.decidedBy }) }}</small>
        <small v-if="one.note">{{ one.note }}</small>
        <small v-if="one.toFix.length">{{ t('vendorDecisions.toFix') }}: {{ one.toFix.map((key) => t(`vendorDecisions.part.${key}`)).join(', ') }}</small>
      </li>
    </ol>
  </details>
</template>

<script setup>
/** Every decision on one profile: the version it was made on, who, why and when (VD-05). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ vendorId: { type: String, required: true } })
const { t, locale } = useI18n()
const items = ref(null)
const error = ref('')

async function load() {
  error.value = ''
  try {
    const answer = await vendorApplicationService.decisions(props.vendorId)
    items.value = answer?.data ?? answer ?? []
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
</script>

<style scoped>
.log { margin-top: 12px; font-size: 14px; }
summary { min-height: 40px; cursor: pointer; }
ol { margin: 0; padding: 0; list-style: none; }
li { padding: 8px 0; border-top: 1px solid var(--line, #e1e6e1); overflow-wrap: anywhere; }
small { display: block; color: var(--ink-3, #5d6b63); font-size: 13px; }
.error { color: var(--rose-ink, #9b2c2c); }
</style>
