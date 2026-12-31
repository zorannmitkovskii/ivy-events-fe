<template>
  <section v-if="status && status !== 'APPROVED'" :class="['vendor-status', TONE[status]]" data-testid="vendor-status">
    <div class="text">
      <h2>{{ t(`vendorStatus.${status}.title`) }}</h2>
      <p>{{ t(`vendorStatus.${status}.text`) }}</p>
      <p v-if="application.reviewNote" class="reason"><b>{{ t('vendorStatus.reason') }}:</b> {{ application.reviewNote }}</p>

      <template v-if="toFix.length">
        <p class="missing-title">{{ t('vendorDecisions.toFix') }}:</p>
        <ul class="missing" data-testid="to-fix">
          <li v-for="part in toFix" :key="part"><RouterLink :to="FIX_PLACE[part]">{{ t(`vendorDecisions.part.${part}`) }}</RouterLink></li>
        </ul>
      </template>

      <template v-if="canSubmit">
        <p v-if="!missing.length" class="ready">{{ t('vendorStatus.ready') }}</p>
        <template v-else>
          <p class="missing-title">{{ t('vendorStatus.missing') }}:</p>
          <ul class="missing">
            <li v-for="item in missing" :key="item.key">
              <RouterLink :to="placeOf(item)">{{ labelOf(item) }}</RouterLink>
            </li>
          </ul>
        </template>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>

    <!-- The application form has its own button: it saves what is typed first. -->
    <button
      v-if="canSubmit && route.name !== 'vendor.application'"
      type="button"
      class="btn btn-primary btn-sm"
      :disabled="busy || missing.length > 0"
      @click="run(submit)"
    >{{ t('vendorStatus.submit') }}</button>
    <button
      v-else-if="status === 'REJECTED' && isOwner"
      type="button"
      class="btn btn-primary btn-sm"
      :disabled="busy"
      @click="run(restart)"
    >{{ t('vendorStatus.restart') }}</button>
  </section>
  <VendorDraftBanner v-else-if="status === 'APPROVED' && (application.draft?.state || application.draft?.withdrawn)" :draft="application.draft" />
</template>

<script setup>
/**
 * Where a vendor's profile stands, on every screen of the portal until it is
 * public: the status, the reason Ivy gave, and each missing thing as a link to
 * the screen that has it.
 */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import VendorDraftBanner from '@/components/vendor/VendorDraftBanner.vue'
import { useVendorApplication } from '@/composables/useVendorApplication'
import { hasRole } from '@/services/auth.service'
import { getErrorMessage } from '@/services/apiError'

const TONE = { DRAFT: 'info', SUBMITTED: 'info', CHANGES_REQUESTED: 'warn', REJECTED: 'bad', SUSPENDED: 'bad' }
const PLACE = {
  BASICS: { name: 'vendor.profile' },
  CONTACT: { name: 'vendor.profile', query: { tab: 'contact' } },
  TRADE: { name: 'vendor.application' },
  PORTFOLIO: { name: 'vendor.portfolio' },
}

const SERVICES = { name: 'vendor.profile', query: { tab: 'services' } }
const placeOf = (item) => (item.key === 'services' ? SERVICES : PLACE[item.section] ?? PLACE.BASICS)

/** Where each marked part is changed (VD-05). */
const FIX_PLACE = {
  name: PLACE.BASICS, type: PLACE.TRADE, description: PLACE.BASICS, city: PLACE.BASICS, contact: PLACE.CONTACT,
  trade: PLACE.TRADE, services: SERVICES, photos: PLACE.PORTFOLIO,
}

const { t } = useI18n()
const route = useRoute()
const { application, submit, restart } = useVendorApplication()

const busy = ref(false)
const error = ref('')
// Staff see where the profile stands; sending it is the owner's.
const isOwner = hasRole('VENDOR')

const status = computed(() => application.value?.approvalStatus)
const missing = computed(() => application.value?.missing ?? [])
const toFix = computed(() => (application.value?.toFix ?? []).filter((part) => FIX_PLACE[part]))
const canSubmit = computed(() => isOwner && ['DRAFT', 'CHANGES_REQUESTED'].includes(status.value))

function labelOf({ key }) {
  if (['photos', 'contact', 'type', 'services'].includes(key)) return t(`vendorStatus.${key}`)
  return t(application.value.fields?.find((field) => field.key === key)?.labelKey ?? `vendor.field.${key}`)
}

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.vendor-status {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
  padding: 16px 20px;
  border: 1px solid var(--line-2);
  border-radius: 12px;
  background: var(--mist-2);
  color: var(--ink);
}

.vendor-status.warn { border-color: var(--warning); background: var(--warning-pale); }
.vendor-status.bad { border-color: var(--error); background: var(--error-pale); }

.text { flex: 1 1 280px; min-width: 0; }
h2 { margin: 0; font-size: 17px; }
p { margin: 4px 0 0; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.missing-title, .ready { margin-top: 10px; font-weight: 600; }
.missing { display: flex; flex-wrap: wrap; gap: 0 16px; margin: 2px 0 0; padding: 0; list-style: none; }
.missing a { display: inline-block; padding: 8px 0; font-size: 14px; color: inherit; text-decoration: underline; }
.error { color: var(--error); }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
