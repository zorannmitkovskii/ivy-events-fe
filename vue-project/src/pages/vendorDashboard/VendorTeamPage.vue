<template>
  <div class="vendor-team">
    <PageHead :title="t('vendorWork.team.title')" :subtitle="t('vendorWork.team.subtitle')" />

    <div class="two-col">
      <section class="card">
        <div class="head">
          <div>
            <h3>{{ t('vendorWork.team.members') }}</h3>
            <p class="lede">{{ t('vendorWork.team.membersHint') }}</p>
          </div>
          <button v-if="isOwner" type="button" class="btn btn-primary btn-sm" @click="inviting = !inviting">
            + {{ t('vendorWork.team.invite') }}
          </button>
        </div>

        <form v-if="inviting" class="invite-form" @submit.prevent="invite(draft)">
          <label class="field"><span>{{ t('vendorWork.team.email') }} *</span><input v-model.trim="draft.email" type="email" maxlength="255" required data-testid="invite-email" /></label>
          <label class="field">
            <span>{{ t('vendorWork.team.role') }}</span>
            <select v-model="draft.role" data-testid="invite-role">
              <option v-for="role in ROLES" :key="role" :value="role">{{ t(`vendorWork.team.roles.${role}.name`) }} — {{ t(`vendorWork.team.roles.${role}.scope`) }}</option>
            </select>
          </label>
          <p class="note span2">{{ t('vendorWork.team.inviteNote') }}</p>
          <div class="span2 form-actions">
            <button type="button" class="btn btn-ghost btn-sm" @click="inviting = false">{{ t('vendorWork.team.cancel') }}</button>
            <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">{{ t('vendorWork.team.send') }}</button>
          </div>
        </form>

        <div v-if="fresh" class="fresh" role="status" data-testid="invite-link">
          <p>{{ t(fresh.emailSent ? 'agencyInvites.sent' : 'agencyInvites.notSent', { email: fresh.email }) }} {{ t('agencyInvites.linkHint', { email: fresh.email }) }}</p>
          <span><input :value="fresh.link" readonly :aria-label="t('agencyInvites.link')" @focus="$event.target.select()" />
            <button type="button" class="btn btn-ghost btn-sm" @click="copy">{{ t(copied ? 'common.copied' : 'common.copy') }}</button></span>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <ul v-if="invites.length" class="lines">
          <li v-for="one in invites" :key="one.id" class="line" data-testid="open-invite">
            <div><b>{{ one.email }}</b><small>{{ t(`vendorWork.team.roles.${one.role}.name`) }} · {{ t(one.status === 'EXPIRED' ? 'agencyInvites.expiredAt' : 'agencyInvites.until', { date: momentText(one.expiresAt, locale) }) }}</small></div>
            <span class="row-end">
              <button type="button" class="link-btn quiet" :disabled="busy" @click="invite(one)">{{ t('agencyInvites.resend') }}</button>
              <button type="button" class="link-btn" :disabled="busy" @click="withdraw(one)">{{ t('agencyInvites.withdraw') }}</button>
            </span>
          </li>
        </ul>

        <ul v-if="members.length" class="lines">
          <li v-for="member in members" :key="member.id" class="line">
            <div class="person">
              <span class="av">{{ initials(fullName(member)) || '?' }}</span>
              <div>
                <b>{{ fullName(member) }}</b>
                <small>{{ member.email }}</small>
              </div>
            </div>
            <span class="row-end">
              <span class="pill slate">{{ member.role ? t(`vendorWork.team.roles.${member.role}.name`) : t('vendorWork.team.customRole') }}</span>
              <button v-if="isOwner" type="button" class="link-btn" data-testid="member-remove" @click="leavingMember = member">{{ t('vendorWork.team.remove') }}</button>
            </span>
          </li>
        </ul>
        <div v-else-if="!loading" class="empty-box">
          <b>{{ t('vendorWork.team.none') }}</b>
          <p>{{ t('vendorWork.team.noneHint') }}</p>
        </div>
      </section>

      <aside class="card">
        <h3>{{ t('vendorWork.team.byRole') }}</h3>
        <p class="lede">{{ t('vendorWork.team.byRoleHint') }}</p>
        <ul class="lines">
          <li class="line">
            <div><b>{{ t('vendorWork.team.roles.OWNER.name') }}</b><small>{{ t('vendorWork.team.roles.OWNER.scope') }}</small></div>
            <span class="pill green">{{ t('vendorWork.team.full') }}</span>
          </li>
          <li v-for="role in ROLES" :key="role" class="line">
            <div><b>{{ t(`vendorWork.team.roles.${role}.name`) }}</b><small>{{ t(`vendorWork.team.roles.${role}.scope`) }}</small></div>
            <span class="pill slate">{{ t(`vendorWork.team.roles.${role}.tag`) }}</span>
          </li>
        </ul>
        <RouterLink v-if="isOwner" class="text-link" :to="{ name: 'vendor.privileges' }">{{ t('vendorWork.team.finePermissions') }} →</RouterLink>
      </aside>
    </div>
    <section v-if="isOwner" class="card handover"><AgencyHandover words="vendor" /></section>
    <LeavingDialog :member="leavingMember" @close="leavingMember = null" @removed="removed" />
  </div>
</template>

<script setup>
/**
 * The vendor's team (2026 vendor design, "Тим и дозволи").
 *
 * <p>A few named roles on top of the privilege system rather than beside it.
 * Each is a preset of privileges applied by the server; people come in by an
 * invitation to their own address, which lasts a week (VD-50); the per-privilege screen stays one link away for anything finer.
 * Only the owner manages the team — the server says so too.
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import AgencyHandover from '@/components/agency/AgencyHandover.vue'
import LeavingDialog from '@/components/vendor/LeavingDialog.vue'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { vendorInviteLink, vendorTeamService } from '@/services/vendorTeam.service'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { getUserId, hasRole } from '@/services/auth.service'
import { initials } from '@/utils/agencyFormat.js'

const ROLES = ['SALES', 'PERFORMER', 'FINANCE', 'ASSISTANT', 'EDITOR']

const { t, locale } = useI18n()

const isOwner = computed(() => hasRole('VENDOR'))
const members = ref([])
const loading = ref(true)
const busy = ref(false)
const inviting = ref(false)
const error = ref('')
const draft = reactive({ email: '', role: 'SALES' })
const invites = ref([])
/** The link is shown once, right after inviting: people here answer Viber sooner than e-mail. */
const fresh = ref(null)
const copied = ref(false)

const fullName = (member) => [member.firstName, member.lastName].filter(Boolean).join(' ') || member.email

async function load() {
  loading.value = true
  try {
    // The owner is listed by the role query too; removing yourself from here
    // would lock the business out, so the list is everybody else.
    invites.value = await vendorTeamService.invites()
    members.value = (unwrap(await vendorWorkspaceService.team()) ?? []).filter((member) => member.id !== getUserId())
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (isOwner.value) load()
  else loading.value = false
})

/** Inviting an address again replaces its earlier link. */
async function invite({ email, role }) {
  busy.value = true
  error.value = ''
  try {
    const made = await vendorTeamService.invite(email, role)
    fresh.value = { email: made.invite.email, emailSent: made.emailSent, link: vendorInviteLink(made.token, locale.value) }
    copied.value = false
    draft.email = ''
    inviting.value = false
    await load()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

async function withdraw(one) {
  busy.value = true
  error.value = ''
  try {
    await vendorTeamService.revoke(one.id)
    if (fresh.value?.email === one.email) fresh.value = null
    await load()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

async function copy() {
  copied.value = await navigator.clipboard.writeText(fresh.value.link).then(() => true, () => false)
}

const leavingMember = ref(null)
function removed() {
  leavingMember.value = null
  load()
}
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
.handover { margin-top: 20px; }
.two-col {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.85fr);
  gap: 16px;
  align-items: start;
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 12px;
}

/* The text gives way first; the button is never squeezed under its own words. */
.head > div {
  flex: 1 1 200px;
}

.head .btn {
  flex: none;
}

.card h3 {
  margin: 0 0 4px;
  font-size: 19px;
}

.invite-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 12px 0;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--mist-2);
}

.span2 {
  grid-column: 1 / -1;
}

.field > span {
  display: block;
  margin-bottom: 5px;
  color: var(--ink-3);
  font-size: 12.5px;
  font-weight: 600;
}

.field input,
.field select {
  width: 100%;
  min-height: 38px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  font: inherit;
  font-size: 14px;
}

.note {
  margin: 0;
  color: var(--ink-3);
  font-size: 12.5px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.row-end {
  display: flex;
  align-items: center;
  gap: 10px;
}

.link-btn {
  border: 0;
  background: none;
  color: var(--rose-ink);
  font-size: 13px;
}

.link-btn { min-height: 44px; }
.link-btn.quiet { color: var(--ink-2); }
.fresh { margin: 12px 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--mist-2); }
.fresh p { margin: 0 0 8px; font-size: 14px; overflow-wrap: anywhere; }
.fresh span { display: flex; gap: 8px; }
.fresh input { flex: 1; min-width: 0; min-height: 40px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); }

.empty-box {
  margin-top: 12px;
  padding: 26px;
  border: 1px dashed var(--line);
  border-radius: 10px;
  text-align: center;
  color: var(--ink-3);
}

.empty-box b {
  color: var(--ivy);
}

.text-link {
  display: inline-block;
  margin-top: 10px;
}

.error {
  color: var(--rose-ink);
}

@media (max-width: 1000px) {
  .two-col,
  .invite-form {
    grid-template-columns: 1fr;
  }
}
</style>
