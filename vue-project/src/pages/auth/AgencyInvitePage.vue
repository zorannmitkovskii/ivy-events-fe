<template>
  <!--
    Answering an agency's invitation. Open to anybody holding the link; the
    server accepts it only from an account with the invited, confirmed address.
  -->
  <AuthShell>
    <AuthCard>
      <p v-if="loading">{{ t('common.loading') }}</p>

      <template v-else-if="!invite || invite.status !== 'PENDING'">
        <AuthCardTitle :title="t('agencyInvite.deadTitle')" :subtitle="t(`agencyInvite.dead.${deadReason}`)" />
        <RouterLink class="btn btn-primary" :to="`/${lang}`">{{ t('agencyInvite.home') }}</RouterLink>
      </template>

      <template v-else>
        <AuthCardTitle
          :eyebrow="t('agencyInvite.eyebrow')"
          :title="t(`agencyInvite.${key}.title`, { name: invite.agencyName })"
          :subtitle="t(`agencyInvite.${key}.body`, { name: invite.agencyName })"
        />

        <div v-if="!signedIn" class="stack">
          <p class="note">{{ t('agencyInvite.signInWith', { email: invite.email }) }}</p>
          <RouterLink class="btn btn-primary" :to="{ path: `/${lang}/auth/login`, query: { redirect: route.fullPath } }">{{ t('agencyInvite.signIn') }}</RouterLink>
          <RouterLink class="btn btn-ghost" :to="`/${lang}/auth/signup`">{{ t('agencyInvite.signUp') }}</RouterLink>
        </div>

        <div v-else-if="!rightAccount" class="stack">
          <p class="note" role="alert">{{ t('agencyInvite.wrongAccount', { email: invite.email, current: currentEmail }) }}</p>
          <button type="button" class="btn btn-primary" @click="switchAccount">{{ t('agencyInvite.switchAccount') }}</button>
        </div>

        <div v-else-if="isClient && !events.length" class="stack">
          <p class="note">{{ t('agencyInvite.noEvents') }}</p>
          <RouterLink class="btn btn-primary" :to="`/${lang}/event-category?new=1`">{{ t('agencyInvite.createEvent') }}</RouterLink>
          <button type="button" class="btn btn-ghost" @click="later">{{ t('agencyInvite.later') }}</button>
        </div>

        <form v-else class="stack" @submit.prevent="accept">
          <label v-if="isClient" class="field">
            {{ t('agencyInvite.chooseEvent') }}
            <select v-model="eventId" required>
              <option v-for="event in events" :key="event.id" :value="event.id">{{ eventLabel(event) }}</option>
            </select>
          </label>
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <button type="submit" class="btn btn-primary" :disabled="busy">{{ t(`agencyInvite.${key}.accept`) }}</button>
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
import { agencyInviteService, forgetInvite, rememberInvite } from '@/services/agencyInvite.service'
import { getErrorMessage } from '@/services/apiError'
import { homeForCurrentUser } from '@/router/landing'
import { setEventId } from '@/store/onboarding.store'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const lang = computed(() => route.params.lang || 'mk')
const token = computed(() => String(route.query.token || ''))

const loading = ref(true)
const invite = ref(null)
const failed = ref(false)
const signedIn = ref(false)
const currentEmail = ref('')
const events = ref([])
const eventId = ref('')
const busy = ref(false)
const error = ref('')

const isClient = computed(() => invite.value?.kind === 'CLIENT')
const isSpace = computed(() => invite.value?.kind === 'SPACE')
const key = computed(() => (isSpace.value ? 'space' : isClient.value ? 'client' : 'team'))
const rightAccount = computed(() => currentEmail.value.toLowerCase() === invite.value?.email)
const deadReason = computed(() => invite.value?.status ?? (failed.value ? 'FAILED' : 'UNKNOWN'))

onMounted(async () => {
  readAccount()
  try {
    if (token.value) invite.value = await agencyInviteService.preview(token.value)
    if (invite.value?.status === 'PENDING') {
      // Kept until answered: signing up leads through a code and a sign-in.
      rememberInvite(token.value)
      if (signedIn.value && rightAccount.value && isClient.value) {
        events.value = await agencyInviteService.myEvents()
        eventId.value = events.value[0]?.id ?? ''
      }
    } else {
      forgetInvite()
    }
  } catch (e) {
    invite.value = null
    // A link that names nothing is finished with; a server that did not
    // answer says nothing about the link.
    failed.value = (e?.status ?? e?.response?.status) !== 404
    if (!failed.value) forgetInvite()
  } finally {
    loading.value = false
  }
})

function readAccount() {
  signedIn.value = isAuthenticated()
  if (!signedIn.value) return
  try {
    currentEmail.value = decodeJwtPayload(localStorage.getItem('access_token'))?.email || ''
  } catch {
    currentEmail.value = ''
  }
}

async function accept() {
  busy.value = true
  error.value = ''
  try {
    const accepted = await agencyInviteService.accept(token.value, isClient.value ? eventId.value : null)
    forgetInvite()
    if (isSpace.value) {
      await router.push(`/${lang.value}/shared/${accepted.spaceId}`)
      return
    }
    if (isClient.value) {
      setEventId(accepted.eventId)
      await router.push(`/${lang.value}/dashboard/events/team`)
      return
    }
    // The role is on the account; only a new token carries it.
    try {
      await refreshAccessToken()
    } catch {
      /* handled below: no role in the token means signing in again */
    }
    if (hasRole('AGENCY_MEMBER')) {
      await router.push(`/${lang.value}/agency/dashboard`)
    } else {
      logout()
      await router.push(`/${lang.value}/auth/login`)
    }
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

function switchAccount() {
  logout()
  signedIn.value = false
  currentEmail.value = ''
}

function later() {
  forgetInvite()
  router.push(homeForCurrentUser(lang.value))
}

function eventLabel(event) {
  const [year, month, day] = String(event.date || '').split('-')
  return day ? `${event.name} · ${day}.${month}.${year}` : event.name
}
</script>

<style scoped>
.stack {
  display: grid;
  gap: 12px;
}

.stack .btn {
  justify-content: center;
}

.note {
  margin: 0;
  color: var(--ink-2);
}

.error {
  margin: 0;
  color: var(--rose-ink, #a3352a);
}

.field {
  display: grid;
  gap: 6px;
  color: var(--ink-2);
  font-size: 14.5px;
  font-weight: 600;
}

.field select {
  min-height: 50px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface, #fff);
  color: inherit;
  font-size: 16px;
}
</style>
