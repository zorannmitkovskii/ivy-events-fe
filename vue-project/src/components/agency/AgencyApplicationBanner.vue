<template>
  <!--
    Where an agency signup stands, for the person who made it. Until the
    administrator approves, the account is an ordinary one and nothing else on
    screen says an agency is on its way; after the approval the new role only
    arrives with a fresh token, so the banner offers to fetch it.
  -->
  <div
    v-if="visible"
    class="agency-banner"
    :class="`agency-banner--${application.status.toLowerCase()}`"
    role="status"
    data-testid="agency-application-banner"
  >
    <div class="agency-banner__text">
      <strong>{{ title }}</strong>
      <span>{{ body }}</span>
      <span v-if="openError" class="agency-banner__error" role="alert">{{ openError }}</span>
    </div>
    <div class="agency-banner__actions">
      <button
        v-if="application.status === 'ACTIVE'"
        type="button"
        class="btn btn-primary btn-sm"
        :disabled="opening"
        @click="openAgency"
      >{{ t('agencyApplication.open') }}</button>
      <button
        v-if="application.status === 'REJECTED'"
        type="button"
        class="agency-banner__dismiss"
        :aria-label="t('agencyApplication.dismiss')"
        @click="dismiss"
      >&times;</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { hasRole, isAuthenticated, refreshAccessToken } from '@/services/auth.service'
import { agencyRegistryService, sendStashedApplication, unwrap } from '@/services/agencyRegistry.service'

const DISMISSED_KEY = 'ivy_agency_application_dismissed'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')

const application = ref(null)
const opening = ref(false)
const openError = ref('')
const dismissedId = ref(readDismissed())

const isAgencyStaff = computed(() => hasRole('AGENCY') || hasRole('AGENCY_MEMBER'))

const visible = computed(() => {
  const app = application.value
  if (!app || !app.status) return false
  if (app.status === 'PENDING') return true
  // Approved and already carrying the role: nothing left to say.
  if (app.status === 'ACTIVE') return !isAgencyStaff.value
  if (app.status === 'REJECTED') return dismissedId.value !== app.id
  return false
})

const title = computed(() => t(`agencyApplication.${application.value.status.toLowerCase()}.title`, {
  name: application.value.name,
}))

const body = computed(() => {
  const app = application.value
  if (app.status === 'REJECTED' && app.statusReason) {
    return t('agencyApplication.rejected.bodyWithReason', { reason: app.statusReason })
  }
  return t(`agencyApplication.${app.status.toLowerCase()}.body`, { name: app.name })
})

onMounted(load)

async function load() {
  if (!isAuthenticated()) return
  if (hasRole('ADMIN')) return
  await sendStashedApplication()
  try {
    application.value = unwrap(await agencyRegistryService.mine())
  } catch {
    application.value = null
  }
}

/** The approval is on the account; a refreshed token carries the new role. */
async function openAgency() {
  opening.value = true
  openError.value = ''
  try {
    await refreshAccessToken()
    if (hasRole('AGENCY')) {
      await router.push(`/${lang.value}/agency/dashboard`)
      return
    }
    openError.value = t('agencyApplication.signInAgain')
  } catch {
    openError.value = t('agencyApplication.signInAgain')
  } finally {
    opening.value = false
  }
}

function dismiss() {
  dismissedId.value = application.value?.id || null
  try {
    localStorage.setItem(DISMISSED_KEY, dismissedId.value || '')
  } catch {
    /* not remembered; it shows again next time */
  }
}

function readDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY)
  } catch {
    return null
  }
}

defineExpose({ load })
</script>

<style scoped>
.agency-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0 0 18px;
  padding: 14px 18px;
  border-radius: 14px;
  border: 1px solid var(--ivy-border, #d9ddd6);
  background: var(--ivy-surface-2, #f6f4ec);
  color: var(--ivy-text, #1f2a24);
}

.agency-banner--pending {
  border-color: #e6c66e;
  background: #fff8e6;
}

.agency-banner--active {
  border-color: #8fc4a3;
  background: #eef8f1;
}

.agency-banner--rejected {
  border-color: #e2a7a0;
  background: #fdf1ef;
}

.agency-banner__text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  font-size: 0.9rem;
}

.agency-banner__error {
  color: #a3352a;
}

.agency-banner__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.agency-banner__dismiss {
  border: 0;
  background: none;
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
  color: inherit;
}

@media (max-width: 640px) {
  .agency-banner {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
