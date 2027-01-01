<template>
  <section v-if="link" class="pay-link" data-testid="client-pay-link">
    <h2>{{ t('payLink.title') }}</h2>
    <p role="status" data-testid="pay-link-status">{{ t(`payLink.status.${link.status}`, { day: dayText(link.expiresAt, locale) }) }}</p>
    <template v-if="link.token">
      <p>{{ t('payLink.send') }}</p>
      <div class="row">
        <input :value="address" readonly :aria-label="t('payLink.title')" data-testid="pay-link-address" @focus="$event.target.select()" />
        <button type="button" class="act main" @click="copy">{{ t(copied ? 'payLink.copied' : 'payLink.copy') }}</button>
      </div>
    </template>
    <p v-else-if="link.status === 'OPEN'" class="note">{{ t('payLink.shownOnce') }}</p>
    <button v-if="link.status === 'OPEN'" type="button" class="act" :disabled="busy" data-testid="pay-link-revoke" @click="revoke">{{ t('payLink.revoke') }}</button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** The link the agency sent so that its client pays for this event, and what became of it (AG-26). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { dayText } from '@/composables/useAdminNames'
import { hasRole } from '@/services/auth.service'
import { getErrorMessage } from '@/services/apiError'
import { paymentLinkService } from '@/services/paymentLink.service'

const props = defineProps({ eventId: { type: String, default: '' } })
const emit = defineEmits(['offered'])
const { t, locale } = useI18n()
const router = useRouter()
const link = ref(null)
const busy = ref(false)
const copied = ref(false)
const error = ref('')
const address = computed(() => link.value?.token
  ? window.location.origin + router.resolve({ name: 'payLink', params: { lang: locale.value, token: link.value.token } }).href : '')

async function load() {
  const id = props.eventId
  link.value = null
  emit('offered', false)
  if (!id || !(hasRole('AGENCY') || hasRole('AGENCY_MEMBER'))) return
  try {
    const found = await paymentLinkService.current(id)
    if (id !== props.eventId) return
    link.value = found?.status ? found : null
    emit('offered', true)
  } catch { /* not the agency's event: the page stands without it */ }
}

/** Throws what the server refused; the page explains it as for any other order. */
async function create(order) {
  copied.value = false
  error.value = ''
  link.value = await paymentLinkService.create(props.eventId, order)
}

async function revoke() {
  busy.value = true
  error.value = ''
  try {
    await paymentLinkService.revoke(props.eventId)
    link.value = null
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(address.value)
    copied.value = true
  } catch {
    error.value = t('payLink.copyFailed')
  }
}

watch(() => props.eventId, load, { immediate: true })
defineExpose({ create })
</script>

<style scoped>
.pay-link { display: grid; gap: 10px; justify-items: start; margin-bottom: 20px; padding: 16px 20px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.pay-link h2 { margin: 0; font-size: 18px; }
.pay-link p { margin: 0; }
.note { color: var(--ink-3); }
.row { display: flex; flex-wrap: wrap; gap: 8px; width: 100%; }
.row input { flex: 1 1 220px; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface, #fff); color: inherit; font: inherit; }
.act { min-height: 44px; padding: 0 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface, #fff); color: inherit; font: inherit; cursor: pointer; }
.act.main { border-color: #1f3d31; background: #1f3d31; color: #fff; }
.error { color: #b00020; }
</style>
