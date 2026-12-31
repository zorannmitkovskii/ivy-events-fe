<template>
  <section class="se-domain" data-testid="site-domain">
    <h3>{{ t('agencyDomain.title') }}</h3>
    <p class="se-hint">{{ t('agencyDomain.intro') }}{{ host ? ` ${t('agencyDomain.ivyStays', { address: host })}` : '' }}</p>
    <template v-if="view">
      <p v-if="!view.allowed" class="note" data-testid="domain-locked">{{ t('agencyDomain.locked') }}</p>
      <form v-if="!view.domain && view.allowed" class="ask" @submit.prevent="run(() => agencySiteService.claimDomain(name.trim()))">
        <label><span>{{ t('agencyDomain.name') }}</span><input v-model="name" maxlength="253" placeholder="agencija.mk" autocapitalize="off" spellcheck="false" :disabled="busy" data-testid="domain-name" /></label>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !name.trim()">{{ t('agencyDomain.start') }}</button>
      </form>

      <template v-if="view.domain">
        <p class="name"><b>{{ view.domain }}</b></p>
        <ul class="states">
          <li :class="{ ok: proven }" data-testid="domain-owner">{{ t(proven ? 'agencyDomain.ownerOk' : 'agencyDomain.ownerWait') }}</li>
          <li :class="{ ok: live }" data-testid="domain-secure">{{ t(live ? 'agencyDomain.secureOk' : 'agencyDomain.secureWait') }}</li>
        </ul>
        <p v-if="view.problem" class="note" role="status" data-testid="domain-problem">{{ view.problem }}</p>

        <div v-if="!proven" class="dns-step">
          <h4>{{ t('agencyDomain.step1') }}</h4>
          <p>{{ t('agencyDomain.step1Text') }}</p>
          <dl>
            <div><dt>{{ t('microsite.recordType') }}</dt><dd>TXT</dd></div>
            <div v-for="[label, value] in [['recordName', view.recordName], ['recordValue', view.recordValue]]" :key="label">
              <dt>{{ t(`microsite.${label}`) }}</dt>
              <dd><code>{{ value }}</code><button type="button" class="btn btn-ghost btn-sm" @click="copy(value)">{{ copied === value ? t('agencyDomain.copied') : t('agencyDomain.copy') }}</button></dd>
            </div>
          </dl>
        </div>
        <div v-else-if="!live" class="dns-step">
          <h4>{{ t('agencyDomain.step2') }}</h4>
          <p>{{ t('agencyDomain.step2Text') }}</p>
          <dl v-if="host"><div><dt>CNAME</dt><dd><code>{{ host }}</code></dd></div></dl>
          <p v-if="host" class="se-hint">{{ t('microsite.pointApexHint', { target: host }) }}</p>
        </div>

        <p v-if="view.checkedAt" class="se-hint">{{ t('agencyDomain.checked', { when: momentText(view.checkedAt, locale) }) }}</p>
        <div class="acts">
          <button v-if="view.allowed" type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="domain-check" @click="run(agencySiteService.checkDomain)">{{ t('microsite.checkNow') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="domain-release" @click="release">{{ t('agencyDomain.release') }}</button>
        </div>
      </template>
    </template>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** The agency's own domain: prove it, point it, and see what is still missing (AG-115). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { agencySiteService } from '@/services/agencySite.service'
import { getErrorMessage } from '@/services/apiError'

defineProps({
  /** The address under Ivy's domain, which stays whatever happens here. */
  host: { type: String, default: '' },
})
const { t, locale } = useI18n()

const view = ref(null)
const name = ref('')
const busy = ref(false)
const error = ref('')
const copied = ref('')
const live = computed(() => view.value?.status === 'ACTIVE')
const proven = computed(() => live.value || view.value?.status === 'VERIFIED')

async function run(work) {
  busy.value = true
  error.value = ''
  try {
    view.value = await work()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

async function release() {
  if (!await confirmDialog(t('agencyDomain.askRelease', { domain: view.value.domain }), { confirmLabel: t('agencyDomain.release'), danger: true })) return
  await run(agencySiteService.releaseDomain)
}

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    copied.value = value
  } catch {
    // The value is on the screen and can be selected by hand.
  }
}

onMounted(() => run(agencySiteService.domain))
</script>

<style scoped>
.se-domain { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--line); }
.se-domain p, h3, h4 { margin: 0; overflow-wrap: anywhere; }
h3 { font-size: 16px; }
h4 { font-size: 14.5px; }
.se-hint { color: var(--ink-3); font-size: 13px; }
.ask { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; }
label { display: grid; flex: 1 1 220px; gap: 6px; font-size: 13.5px; font-weight: 600; }
input { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; font-weight: 400; }
.name { font-size: 17px; }
.states { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 14px; }
.states li::before { content: '○ '; }
.states li.ok { color: var(--moss); font-weight: 600; }
.states li.ok::before { content: '✓ '; }
.note { padding: 10px 12px; border-radius: 8px; background: color-mix(in srgb, var(--gold) 14%, transparent); font-size: 13.5px; }
.dns-step { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--line); border-radius: 12px; font-size: 14px; }
dl { display: grid; gap: 10px; margin: 0; }
dt { color: var(--ink-3); font-size: 12.5px; }
dd { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0; }
code { overflow-wrap: anywhere; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
</style>
