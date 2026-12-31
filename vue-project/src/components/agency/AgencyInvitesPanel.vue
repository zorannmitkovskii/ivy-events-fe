<template>
  <!--
    Invitations by email, for the agency's owner: colleagues on the team page,
    couples on the clients page. The link is shown once after sending, because
    people here answer Viber sooner than email.
  -->
  <section class="card invites" :data-testid="`agency-invites-${kind.toLowerCase()}`">
    <h2>{{ t(`agencyInvites.${key}.title`) }}</h2>
    <p class="lede">{{ t(`agencyInvites.${key}.hint`) }}</p>

    <form class="invite-form" @submit.prevent="send(email)">
      <input
        ref="input"
        v-model.trim="email"
        type="email"
        maxlength="255"
        required
        :placeholder="t('agencyInvites.emailPlaceholder')"
        :aria-label="t('agencyInvites.email')"
      />
      <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !email">
        {{ t('agencyInvites.send') }}
      </button>
    </form>

    <p v-if="error" class="warn" role="alert">{{ error }}</p>

    <div v-if="fresh" class="fresh" role="status">
      <span>{{ t(fresh.emailSent ? 'agencyInvites.sent' : 'agencyInvites.notSent', { email: fresh.email }) }}</span>
      <div class="fresh-link">
        <input :value="fresh.link" readonly :aria-label="t('agencyInvites.link')" @focus="$event.target.select()" />
        <button type="button" class="btn btn-ghost btn-sm" @click="copy">
          {{ copied ? t('common.copied') : t('common.copy') }}
        </button>
      </div>
      <small>{{ t('agencyInvites.linkHint', { email: fresh.email }) }}</small>
    </div>

    <ul v-if="invites.length" class="lines">
      <li v-for="invite in invites" :key="invite.id" class="line">
        <div>
          <b>{{ invite.email }}</b>
          <small>{{ t(`agencyInvites.status.${invite.status}`) }}<template v-if="when(invite)"> · {{ when(invite) }}</template></small>
          <small>{{ about(invite) }}</small>
        </div>
        <div v-if="invite.status !== 'ACCEPTED'" class="actions">
          <button type="button" class="link-btn" :disabled="busy" @click="send(invite.email)">{{ t('agencyInvites.resend') }}</button>
          <button type="button" class="link-btn" :disabled="busy" @click="withdraw(invite)">{{ t('agencyInvites.withdraw') }}</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { agencyInviteService, inviteLink } from '@/services/agencyInvite.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({
  kind: { type: String, required: true, validator: (value) => ['TEAM', 'CLIENT'].includes(value) },
})

const { t, locale } = useI18n()
const key = computed(() => props.kind.toLowerCase())

const input = ref(null)
const email = ref('')
const invites = ref([])
const fresh = ref(null)
const copied = ref(false)
const busy = ref(false)
const error = ref('')

async function load() {
  try {
    invites.value = await agencyInviteService.list(props.kind)
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

/** Sending again replaces the earlier link, so "resend" is the same call. */
async function send(address) {
  await run(async () => {
    const created = await agencyInviteService.create(props.kind, address)
    fresh.value = {
      email: created.invite.email,
      emailSent: created.emailSent,
      link: inviteLink(created.token, locale.value),
    }
    copied.value = false
    email.value = ''
  })
}

async function withdraw(invite) {
  await run(async () => {
    await agencyInviteService.revoke(invite.id)
    if (fresh.value?.email === invite.email) fresh.value = null
  })
}

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
    await load()
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(fresh.value.link)
    copied.value = true
  } catch {
    /* clipboard blocked: the link is on screen and selects on focus */
  }
}

/** The server writes UTC; the last day of a week-long invitation is a local one, to the minute. */
function localTime(value) {
  if (!value) return ''
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Skopje', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(`${String(value).slice(0, 19)}Z`)).map((part) => [part.type, part.value]))
  return `${parts.day}.${parts.month}.${parts.year}, ${parts.hour}:${parts.minute}`
}

function when(invite) {
  if (invite.status === 'ACCEPTED') return localTime(invite.acceptedAt)
  return invite.expiresAt ? t(`agencyInvites.${invite.status === 'EXPIRED' ? 'expiredAt' : 'until'}`, { date: localTime(invite.expiresAt) }) : ''
}

/** For which role, and who asked (AG-51). */
function about(invite) {
  return [
    t(`agencyInvites.role.${key.value}`),
    invite.invitedByName && t('agencyInvites.by', { name: invite.invitedByName }),
  ].filter(Boolean).join(' · ')
}

/** @param address fills the empty box, to be checked and sent by hand */
function focus(address) {
  if (typeof address === 'string' && address && !email.value) email.value = address
  input.value?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  input.value?.focus({ preventScroll: true })
}

onMounted(load)
defineExpose({ focus, reload: load })
</script>

<style scoped src="./agency-panels.css"></style>

<style scoped>
.invites {
  margin-top: 24px;
}

.invites h2 {
  margin: 0;
  font-size: 20px;
}

.invite-form,
.fresh-link {
  display: flex;
  gap: 10px;
  margin: 14px 0;
}

.invite-form input,
.fresh-link input {
  flex: 1;
  min-width: 0;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface, #fff);
  color: inherit;
  font: inherit;
}

.fresh {
  margin: 4px 0 16px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--mist-2);
  font-size: 14px;
}

.fresh-link {
  margin: 10px 0 6px;
}

.fresh small {
  color: var(--ink-3);
}

.warn {
  color: var(--rose-ink);
  font-size: 14px;
}

.actions {
  display: flex;
  flex-shrink: 0;
  gap: 12px;
}

.link-btn {
  padding: 4px 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 13px;
  text-decoration: underline;
  cursor: pointer;
}

.link-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

@media (max-width: 520px) {
  .invite-form {
    flex-direction: column;
  }

  .invite-form input {
    flex: none;
  }
}
</style>
