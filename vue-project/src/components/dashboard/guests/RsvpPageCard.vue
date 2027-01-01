<template>
  <section v-if="page && (page.included || page.price != null)" class="rsvp-page" data-testid="rsvp-page-card">
    <div v-if="!page.included" class="offer">
      <div>
        <h2>{{ t('rsvpPage.title') }}</h2>
        <p>{{ t('rsvpPage.offer') }}</p>
      </div>
      <router-link class="btn btn-primary" :to="{ name: 'dashboard.packages', params: { lang: locale } }" data-testid="rsvp-page-buy">{{ t('rsvpPage.buy', { amount: `${planMoney(page.price)} ${t('vendorPlan.den')}` }) }}</router-link>
    </div>
    <details v-else>
      <summary>{{ t('rsvpPage.title') }}<span>{{ seats }}</span></summary>
      <LinkCard :title="t('rsvpPage.link')" :description="t('rsvpPage.linkHint')" :url="address" share qr-file-name="rsvp-qr-code.png">
        <template #footer>
          <form class="limit" @submit.prevent="save">
            <label>{{ t('rsvpPage.capacity') }}<input v-model="capacity" type="number" min="1" max="100000" step="1" data-testid="rsvp-page-capacity" /></label>
            <button type="submit" class="btn btn-ghost" :disabled="busy">{{ t('common.save') }}</button>
            <p v-if="saved" role="status">{{ t('vendorPlan.saved') }}</p>
            <p v-if="error" class="error" role="alert">{{ error }}</p>
          </form>
        </template>
      </LinkCard>
    </details>
  </section>
</template>

<script setup>
/** The link and QR code guests answer on without an invitation from Ivy, and how many of them fit (AG-30). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import LinkCard from '@/components/dashboard/settings/LinkCard.vue'
import { getErrorMessage } from '@/services/apiError'
import { rsvpPageService } from '@/services/rsvpPage.service'
import { planMoney } from '@/utils/planMoney'

const props = defineProps({ eventId: { type: String, default: '' } })
const { t, locale } = useI18n()
const router = useRouter()
const page = ref(null)
const capacity = ref('')
const busy = ref(false)
const saved = ref(false)
const error = ref('')
const address = computed(() => window.location.origin + router.resolve({ name: 'rsvpPage', params: { lang: locale.value, eventId: props.eventId } }).href)
const seats = computed(() => page.value.capacity
  ? t('rsvpPage.seats', { coming: page.value.coming, capacity: page.value.capacity }) : t('rsvpPage.coming', { coming: page.value.coming }))

function show(found) {
  page.value = found
  capacity.value = found?.capacity ?? ''
}

async function save() {
  busy.value = true
  saved.value = false
  error.value = ''
  try {
    show(await rsvpPageService.limit(props.eventId, capacity.value === '' ? null : Number(capacity.value)))
    saved.value = true
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

watch(() => props.eventId, async (id) => {
  show(null)
  const found = id ? await rsvpPageService.settings(id).catch(() => null) : null
  if (id === props.eventId) show(found)
}, { immediate: true })
</script>

<style scoped>
.rsvp-page { margin-bottom: 20px; padding: 16px 20px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.offer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
h2 { margin: 0; font-size: 18px; }
p { margin: 4px 0 0; }
summary { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; min-height: 44px; align-items: center; font-weight: 600; cursor: pointer; }
summary span { color: var(--ink-3); font-weight: 400; }
.limit { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; margin-top: 16px; }
.limit label { display: grid; gap: 6px; font-weight: 600; }
.limit input { min-height: 44px; max-width: 200px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface, #fff); color: inherit; font: inherit; }
.limit p { flex-basis: 100%; }
.error { color: #b00020; }
</style>
