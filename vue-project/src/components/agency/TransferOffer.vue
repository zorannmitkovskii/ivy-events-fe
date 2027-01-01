<template>
  <section v-if="offer?.mine" class="card transfer" data-testid="transfer-offer">
    <h3>{{ t(`${words}Transfer.askedTitle`, { name: offer.agency ?? offer.vendor, agency: offer.agency }) }}</h3>
    <p>{{ t(`${words}Transfer.askedText`, { name: offer.from, day: formatDay(offer.expiresAt, locale) }) }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="acts">
      <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="accept">{{ t(`${words}Transfer.accept`) }}</button>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="decline">{{ t(`${words}Transfer.decline`) }}</button>
    </div>
  </section>
</template>

<script setup>
/** Shown to the one member who was asked to take over the agency (AG-124). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { confirmDialog } from '@/composables/useConfirm'
import { agencyHandoverService, vendorHandoverService } from '@/services/agencyHandover.service'
import { getErrorMessage } from '@/services/apiError'
import { hasRole, logout, refreshAccessToken } from '@/services/auth.service'
import { formatDay } from '@/utils/agencyFormat.js'

const props = defineProps({
  /** Which words: an agency's, or a vendor's business profile (VD-77). */
  words: { type: String, default: 'agency' },
})
const service = props.words === 'vendor' ? vendorHandoverService : agencyHandoverService
const { t, locale } = useI18n()
const route = useRoute()
const offer = ref(null)
const busy = ref(false)
const error = ref('')

onMounted(async () => {
  offer.value = await service.transfer().catch(() => null)
})

async function answer(work) {
  busy.value = true
  error.value = ''
  try {
    await work()
    offer.value = null
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
const decline = () => answer(() => service.decline())

async function accept() {
  if (!(await confirmDialog(t(`${props.words}Transfer.acceptSure`), { confirmLabel: t(`${props.words}Transfer.accept`) }))) return
  if (!(await answer(() => service.accept()))) return
  // The role is on the account; only a new token carries it.
  await refreshAccessToken().catch(() => {})
  const lang = route?.params?.lang || 'mk'
  if (hasRole(props.words.toUpperCase())) return window.location.assign(props.words === 'vendor' ? `/${lang}/vendor` : `/${lang}/agency/dashboard`)
  logout()
  window.location.assign(`/${lang}/auth/login`)
}
</script>

<style scoped>
.transfer { margin-bottom: 18px; }
.transfer h3 { margin: 0 0 6px; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
.error { color: var(--rose-ink); }
</style>
