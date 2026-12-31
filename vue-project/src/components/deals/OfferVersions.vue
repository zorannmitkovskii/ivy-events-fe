<template>
  <details class="versions" @toggle="$event.target.open && !versions && !given && load()">
    <summary :data-testid="`versions-${inquiryId || 'link'}`">{{ t('deals.versions') }}</summary>
    <p v-if="error" class="versions__error" role="alert">{{ error }}</p>
    <ol v-if="shown">
      <li v-for="quote in shown" :key="quote.id">
        <b>{{ t('quotes.version', { n: quote.version }) }} · {{ t(`deals.quoteStatus.${quote.status}`) }}</b>
        <small>{{ t('deals.sentAt', { who: quote.vendorName || '—', when: momentText(quote.createdAt, locale) }) }}</small>
        <small v-if="quote.acceptedAt || quote.decidedAt">{{ t(`deals.quoteStatus.${quote.status}`) }}: {{ quote.clientName || '—' }}, {{ momentText(quote.acceptedAt || quote.decidedAt, locale) }}</small>
        <small v-if="quote.decisionNote">{{ t('deals.declinedBecause', { reason: quote.decisionNote }) }}</small>
        <OfferSheet :quote="quote" />
      </li>
    </ol>
  </details>
</template>

<script setup>
/** Every version of one offer, with who answered it and when; the same for both sides (VD-20). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import OfferSheet from '@/components/deals/OfferSheet.vue'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { quotesService } from '@/services/quotes.service'

const props = defineProps({
  inquiryId: { type: String, default: '' },
  /** Already read by whoever shows them; otherwise they are asked for once opened. */
  given: { type: Array, default: null },
})

const { t, locale } = useI18n()
const versions = ref(null)
const error = ref('')
const shown = computed(() => props.given ?? versions.value)

async function load() {
  error.value = ''
  try {
    versions.value = (await quotesService.history(props.inquiryId))?.data ?? []
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
</script>

<style scoped>
.versions summary { display: flex; align-items: center; min-height: 44px; cursor: pointer; font-weight: 600; }
.versions ol { display: grid; gap: 18px; margin: 0; padding: 0; list-style: none; }
.versions li { display: grid; gap: 4px; }
.versions small { color: var(--ink-2, #4b5a52); font-size: 14px; }
.versions__error { color: #a4312a; }
</style>
