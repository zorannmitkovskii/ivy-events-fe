<template>
  <AuthShell>
    <!-- An agency page opened by an account with no agency (AG-38). It only
         explains: nothing is created or saved from here. -->
    <AuthCard>
      <AuthCardTitle :title="t('agencyNoAccess.title')" :subtitle="t('agencyNoAccess.body')" />
      <AgencyApplicationBanner />
      <div class="stack" data-testid="agency-no-access">
        <p v-if="email" class="note">{{ t('agencyNoAccess.signedInAs', { email }) }}</p>
        <button type="button" class="btn btn-primary" @click="toOwnSpace">{{ t('agencyNoAccess.ownSpace') }}</button>
        <RouterLink v-if="draftLink" class="btn btn-ghost" :to="draftLink">{{ t('agencyNoAccess.continueDraft') }}</RouterLink>
        <button type="button" class="btn btn-ghost" @click="switchAccount">{{ t('agencyNoAccess.switchAccount') }}</button>
        <p v-if="reference" class="note" data-testid="no-access-reference">{{ t('errors.reference', { reference }) }}</p>
      </div>
    </AuthCard>
  </AuthShell>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthCardTitle from '@/components/auth/AuthCardTitle.vue'
import AgencyApplicationBanner from '@/components/agency/AgencyApplicationBanner.vue'
import { draftEditorPath, hasPendingDraft } from '@/composables/useDraftSync'
import { landingAfterAuth } from '@/router/landing'
import { logout } from '@/services/auth.service'
import { flowService } from '@/services/flow.service'
import { decodeJwtPayload } from '@/services/jwt'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')

const email = decodeJwtPayload(localStorage.getItem('access_token'))?.email || ''
const draftLink = computed(() => (hasPendingDraft() ? draftEditorPath(lang.value) : null))

/** Something to give the agency or support when they were sure they had access (AG-129). */
const reference = ref('')
onMounted(() => flowService.signInProblem('NO_AGENCY_ACCESS')
  .then((answer) => { reference.value = answer?.data?.data ?? answer?.data ?? '' })
  .catch(() => {}))

async function toOwnSpace() {
  await router.push(await landingAfterAuth(lang.value))
}

function switchAccount() {
  logout()
  router.push({ path: `/${lang.value}/auth/login`, query: { redirect: `/${lang.value}/agency/dashboard` } })
}
</script>

<style scoped>
.stack {
  display: grid;
  gap: 12px;
}

.note {
  margin: 0;
  color: var(--ink-2);
  font-size: 16px;
  overflow-wrap: anywhere;
}
</style>
