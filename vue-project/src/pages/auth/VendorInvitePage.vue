<template>
  <!-- Answering a vendor's invitation; the server lets in only the invited, confirmed address. -->
  <AuthShell>
    <AuthCard>
      <p v-if="loading">{{ t('common.loading') }}</p>

      <template v-else-if="invite?.status !== 'PENDING'">
        <AuthCardTitle :title="t('agencyInvite.deadTitle')" :subtitle="t(`vendorInvite.dead.${invite?.status ?? (failed ? 'FAILED' : 'UNKNOWN')}`)" />
        <RouterLink class="btn btn-primary" :to="`/${lang}`">{{ t('agencyInvite.home') }}</RouterLink>
      </template>

      <template v-else>
        <AuthCardTitle :eyebrow="t('vendorInvite.eyebrow')" :title="t('agencyInvite.team.title', { name: invite.vendorName })" :subtitle="t('vendorInvite.body')" />
        <p class="note"><b>{{ t(`vendorWork.team.roles.${invite.role}.name`) }}</b> · {{ t(`vendorWork.team.roles.${invite.role}.scope`) }}</p>

        <div v-if="!email" class="stack">
          <p class="note">{{ t('agencyInvite.signInWith', { email: invite.email }) }}</p>
          <RouterLink class="btn btn-primary" :to="{ path: `/${lang}/auth/login`, query: { redirect: route.fullPath } }">{{ t('agencyInvite.signIn') }}</RouterLink>
          <RouterLink class="btn btn-ghost" :to="`/${lang}/auth/signup`">{{ t('agencyInvite.signUp') }}</RouterLink>
        </div>
        <div v-else-if="email.toLowerCase() !== invite.email" class="stack">
          <p class="note" role="alert">{{ t('agencyInvite.wrongAccount', { email: invite.email, current: email }) }}</p>
          <button type="button" class="btn btn-primary" @click="switchAccount">{{ t('agencyInvite.switchAccount') }}</button>
        </div>
        <form v-else class="stack" @submit.prevent="accept">
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <button type="submit" class="btn btn-primary" :disabled="busy" data-testid="vendor-invite-accept">{{ t('agencyInvite.team.accept') }}</button>
          <button type="button" class="btn btn-ghost" :disabled="busy" @click="later">{{ t('agencyInvite.later') }}</button>
        </form>
      </template>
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
import { hasRole, isAuthenticated, logout, refreshAccessToken } from '@/services/auth.service'
import { decodeJwtPayload } from '@/services/jwt'
import { forgetInvite, rememberInvite } from '@/services/agencyInvite.service'
import { vendorTeamService } from '@/services/vendorTeam.service'
import { getErrorMessage } from '@/services/apiError'
import { homeForCurrentUser } from '@/router/landing'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')
const token = computed(() => String(route.query.token || ''))

const loading = ref(true)
const invite = ref(null)
const failed = ref(false)
/** Of the account signed in here; empty when nobody is. */
const email = ref('')
const busy = ref(false)
const error = ref('')

onMounted(async () => {
  email.value = signedInAs()
  try {
    if (token.value) invite.value = await vendorTeamService.preview(token.value)
    // Kept until answered: signing up leads through a code and a sign-in.
    if (invite.value?.status === 'PENDING') rememberInvite(token.value, 'vendor-invite')
    else forgetInvite()
  } catch (failure) {
    failed.value = (failure?.status ?? failure?.response?.status) !== 404
    if (!failed.value) forgetInvite()
  } finally {
    loading.value = false
  }
})

function signedInAs() {
  if (!isAuthenticated()) return ''
  try {
    return decodeJwtPayload(localStorage.getItem('access_token'))?.email || ''
  } catch {
    return ''
  }
}

async function accept() {
  busy.value = true
  error.value = ''
  try {
    await vendorTeamService.accept(token.value)
    forgetInvite()
    // The role is on the account; only a new token carries it.
    await refreshAccessToken().catch(() => null)
    if (hasRole('VENDOR_MEMBER')) {
      await router.push(`/${lang.value}/vendor/home`)
    } else {
      logout()
      await router.push(`/${lang.value}/auth/login`)
    }
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function switchAccount() {
  logout()
  email.value = ''
}

function later() {
  forgetInvite()
  router.push(homeForCurrentUser(lang.value))
}
</script>

<style scoped>
.stack { display: grid; gap: 12px; }
.stack .btn { justify-content: center; }
.note { margin: 0 0 12px; color: var(--ink-2); }
.error { margin: 0; color: var(--rose-ink); }
</style>
