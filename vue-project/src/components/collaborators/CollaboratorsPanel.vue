<template>
  <section class="collab">
    <header class="collab-head">
      <h2 class="collab-title">{{ $t('collaborators.title') }}</h2>
      <p class="collab-sub">
        {{ $t('collaborators.subtitle') }}
      </p>
    </header>

    <p v-if="!mayManage" class="collab-empty" data-testid="collab-readonly">{{ $t('collaborators.readOnly') }}</p>
    <div v-else class="collab-form">
      <label class="collab-label" for="collab-role">{{ $t('collaborators.role') }}</label>
      <select id="collab-role" v-model="role" class="collab-select" :disabled="creating">
        <option value="MEMBER">{{ $t('collaborators.roles.member') }}</option>
        <option value="ADMIN">{{ $t('collaborators.roles.admin') }}</option>
      </select>

      <button class="collab-btn" :disabled="creating || !eventId" @click="create">
        {{ creating
          ? ($t('common.loading'))
          : ($t('collaborators.create')) }}
      </button>
    </div>

    <!-- Shown once, right after creation. The server does not hand the code
         back on the list call in a form anyone should rely on re-reading, and
         the organizer needs to pass it on now. -->
    <div v-if="freshCode" class="collab-fresh">
      <span class="collab-code">{{ freshCode }}</span>
      <button class="collab-copy" @click="copy(freshCode)">
        {{ copied ? ($t('common.copied')) : ($t('common.copy')) }}
      </button>
      <p class="collab-hint">
        {{ $t('collaborators.shareHint') }}
      </p>
    </div>

    <p v-if="error" class="collab-error">{{ error }}</p>

    <ul v-if="invites.length" class="collab-list">
      <li v-for="i in invites" :key="i.code || i.userId + i.claimedAt + i.expiresAt" class="collab-item">
        <span v-if="i.state === 'OPEN'" class="collab-code-sm">{{ i.code }}</span>
        <span v-else-if="i.claimed" class="collab-name">{{ i.name || $t('collaborators.unnamed') }}</span>
        <span v-if="i.state !== 'REMOVED'" class="collab-role">{{ $t(i.mayEdit ? 'collaborators.roles.admin' : 'collaborators.roles.member') }}</span>
        <span :class="['collab-state', i.state === 'OPEN' || i.state === 'ACTIVE' ? 'is-open' : 'is-claimed']">
          {{ $t(`collaborators.state.${i.state}`, { day: dayOf(i.expiresAt) }) }}
        </span>
        <button v-if="i.state === 'ACTIVE' || i.state === 'OPEN'" type="button" class="collab-remove" :disabled="busy" @click="takeBack(i)">
          {{ $t(i.state === 'ACTIVE' ? 'collaborators.remove' : 'collaborators.withdraw') }}
        </button>
      </li>
    </ul>
    <p v-else-if="!loading && mayManage && !error" class="collab-empty">
      {{ $t('collaborators.empty') }}
    </p>
  </section>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { confirmDialog } from '@/composables/useConfirm';
import { formatCalendarDate } from '@/utils/creationDraft';
import { collaboratorsService } from '@/services/collaborators.service';
import { getErrorMessage } from '@/services/apiError';

const props = defineProps({
  eventId: { type: String, default: '' },
});

const { t, locale } = useI18n();
const role = ref('MEMBER');
// Who may only look at the event gives nobody access to it, and sees no codes.
const mayManage = ref(true);
const busy = ref(false);
const invites = ref([]);
const freshCode = ref('');
const copied = ref(false);
const creating = ref(false);
const loading = ref(false);
const error = ref('');

async function load() {
  if (!props.eventId) return;
  loading.value = true;
  error.value = '';
  try {
    invites.value = ((await collaboratorsService.list(props.eventId)) || [])
      // A server from before the states says only whether the code was used.
      .map((invite) => ({ ...invite, state: invite.state || (invite.claimed ? 'ACTIVE' : 'OPEN') }));
    mayManage.value = true;
  } catch (e) {
    invites.value = [];
    if (e?.status === 403) mayManage.value = false;
    else error.value = getErrorMessage(e);
  } finally {
    loading.value = false;
  }
}

async function create() {
  creating.value = true;
  error.value = '';
  copied.value = false;
  try {
    const created = await collaboratorsService.invite(props.eventId, { role: role.value });
    freshCode.value = created.code;
    await load();
  } catch (e) {
    error.value = getErrorMessage(e);
  } finally {
    creating.value = false;
  }
}

const dayOf = (moment) => (moment ? formatCalendarDate(String(moment).slice(0, 10), locale.value) : '');

/** An unused code stops working; a person loses the event at once. */
async function takeBack(invite) {
  const active = invite.state === 'ACTIVE';
  const question = active ? t('collaborators.removeAsk', { name: invite.name || t('collaborators.unnamed') }) : t('collaborators.withdrawAsk');
  if (!(await confirmDialog(question, { danger: true, confirmLabel: t(active ? 'collaborators.remove' : 'collaborators.withdraw') }))) return;
  busy.value = true;
  try {
    if (active) await collaboratorsService.revoke(props.eventId, invite.userId);
    else await collaboratorsService.withdraw(props.eventId, invite.code);
    if (freshCode.value === invite.code) freshCode.value = '';
    await load();
  } catch (e) {
    error.value = getErrorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
  } catch {
    // Clipboard is blocked in plenty of contexts; the code is on screen and
    // selectable, so this is not worth an error message.
  }
}

onMounted(load);
watch(() => props.eventId, () => {
  freshCode.value = '';
  invites.value = [];
  load();
});
</script>

<style scoped>
.collab { padding: 1.5rem; }
.collab-head { margin-bottom: 1.25rem; }
.collab-title { margin: 0 0 0.25rem; font-size: 1.25rem; }
.collab-sub { margin: 0; opacity: 0.75; font-size: 0.9375rem; }

.collab-form { display: flex; gap: 0.75rem; align-items: flex-end; flex-wrap: wrap; }
.collab-label {
  display: block; margin-bottom: 0.375rem;
  font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em;
}
.collab-select { padding: 0.625rem; border: 1px solid var(--border, #d8d8d8); border-radius: 0.5rem; }
.collab-btn {
  padding: 0.625rem 1.25rem; border: 0; border-radius: 0.5rem;
  background: var(--brand-dark, #33452f); color: #fff; cursor: pointer;
}
.collab-btn:disabled { opacity: 0.55; cursor: not-allowed; }

.collab-fresh {
  margin-top: 1.25rem; padding: 1rem;
  border: 1px dashed var(--brand-gold, #b99a5b); border-radius: 0.5rem;
}
.collab-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 1.375rem; letter-spacing: 0.2em;
}
.collab-copy {
  margin-left: 0.75rem; padding: 0.375rem 0.75rem;
  border: 1px solid var(--border, #d8d8d8); border-radius: 0.375rem;
  background: transparent; cursor: pointer;
}
.collab-hint { margin: 0.5rem 0 0; font-size: 0.8125rem; opacity: 0.75; }

.collab-error { margin-top: 1rem; color: var(--danger, #b3261e); font-size: 0.875rem; }
.collab-empty { margin-top: 1.25rem; opacity: 0.7; font-size: 0.9375rem; }

.collab-list { list-style: none; margin: 1.25rem 0 0; padding: 0; }
.collab-item {
  display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; align-items: center;
  padding: 0.625rem 0; border-top: 1px solid var(--border, #eee);
}
.collab-code-sm {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.1em;
}
.collab-name { font-weight: 600; overflow-wrap: anywhere; }
.collab-remove {
  min-height: 44px; padding: 0 0.5rem; border: 0; background: none;
  color: var(--danger, #b3261e); font: inherit; font-size: 0.875rem; font-weight: 600; cursor: pointer;
}
.collab-role { font-size: 0.8125rem; opacity: 0.75; }
.collab-state { margin-left: auto; font-size: 0.8125rem; }
.is-claimed { opacity: 0.6; }
.is-open { color: var(--brand-gold, #b99a5b); }
</style>
