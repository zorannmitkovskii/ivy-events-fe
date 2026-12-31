<template>
  <form class="mine" @submit.prevent="save">
    <h3>{{ t('myNotifications.title') }}</h3>
    <p class="hint">{{ t('myNotifications.lead') }}</p>
    <p v-if="loadError" class="error" role="alert">{{ loadError }}
      <button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('myNotifications.again') }}</button>
    </p>

    <template v-if="form">
      <p v-if="!form.chosen" class="hint" data-testid="never-chosen">{{ t('myNotifications.untouched') }}</p>
      <ul class="kinds">
        <li v-for="line in form.kinds" :key="line.kind">
          <div class="what">
            <b>{{ t(`workspaceInbox.kinds.${line.kind}`) }}</b>
            <small>{{ t(`myNotifications.about.${line.kind}`) }}</small>
          </div>
          <label class="bell"><input v-model="line.bell" type="checkbox" /> {{ t('myNotifications.bell') }}</label>
          <label class="mail">
            <span>{{ t('myNotifications.mail') }}</span>
            <select v-model="line.mail" class="input" :data-testid="`mail-${line.kind}`">
              <option v-for="mode in MODES" :key="mode" :value="mode">{{ t(`myNotifications.mode.${mode}`) }}</option>
            </select>
          </label>
        </li>
      </ul>
      <p class="hint">{{ t('myNotifications.always') }}</p>

      <div class="times">
        <label v-if="daily" class="field"><span>{{ t('myNotifications.digestAt') }}</span>
          <input v-model="form.digestAt" class="input" type="time" required data-testid="digest-at" /></label>
        <label class="field"><span>{{ t('myNotifications.timezone') }}</span>
          <input v-model="form.timezone" class="input" list="my-timezones" required />
          <datalist id="my-timezones"><option v-for="zone in ZONES" :key="zone" :value="zone" /></datalist></label>
      </div>

      <label class="quiet"><input v-model="quiet" type="checkbox" data-testid="quiet" /> {{ t('myNotifications.quiet') }}</label>
      <div v-if="quiet" class="times">
        <label class="field"><span>{{ t('myNotifications.from') }}</span>
          <input v-model="form.quietFrom" class="input" type="time" required data-testid="quiet-from" /></label>
        <label class="field"><span>{{ t('myNotifications.until') }}</span>
          <input v-model="form.quietUntil" class="input" type="time" required data-testid="quiet-until" /></label>
      </div>
      <p v-if="quiet" class="hint">{{ t('myNotifications.quietHint') }}</p>

      <div class="foot">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">{{ t('agencySettings.save') }}</button>
        <span v-if="saved" class="saved" role="status">{{ t('myNotifications.saved') }}</span>
        <span v-if="error" class="error" role="alert">{{ error }}</span>
      </div>
    </template>
  </form>
</template>

<script setup>
/** How the signed-in person alone is told: per kind, in the bell and by mail, on their own clock (AG-58). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { unwrapData, workspaceInboxService } from '@/services/workspaceInbox.service'

const MODES = ['NOW', 'DAILY', 'OFF']
const ZONES = ['Europe/Skopje', 'Europe/Tirane', 'Europe/Belgrade', 'Europe/Sofia', 'Europe/Athens',
  'Europe/Istanbul', 'Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich', 'Europe/London', 'America/New_York']

const { t } = useI18n()
const form = ref(null)
const quiet = ref(false)
const busy = ref(false)
const saved = ref(false)
const error = ref('')
const loadError = ref('')

const daily = computed(() => form.value.kinds.some((line) => line.mail === 'DAILY'))
const hour = (time) => time?.slice(0, 5)

function show(view) {
  quiet.value = Boolean(view.quietFrom)
  form.value = { ...view, digestAt: hour(view.digestAt), quietFrom: hour(view.quietFrom) ?? '21:00', quietUntil: hour(view.quietUntil) ?? '07:00' }
}

async function load() {
  loadError.value = ''
  try {
    const view = unwrapData(await workspaceInboxService.settings())
    if (view?.kinds) show(view)
  } catch (e) {
    loadError.value = getErrorMessage(e)
  }
}

async function save() {
  if (busy.value) return
  busy.value = true
  saved.value = false
  error.value = ''
  try {
    const { timezone, digestAt, kinds, quietFrom, quietUntil } = form.value
    show(unwrapData(await workspaceInboxService.saveSettings({
      timezone: timezone.trim(), digestAt, kinds,
      quietFrom: quiet.value ? quietFrom : null, quietUntil: quiet.value ? quietUntil : null,
    })))
    saved.value = true
  } catch (e) {
    error.value = Object.values(e?.validationErrors || {})[0] ? fieldError(e) : getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

function fieldError(e) {
  const field = Object.keys(e.validationErrors)[0]
  return ['timezone', 'quietUntil', 'digestAt'].includes(field) ? t(`myNotifications.wrong.${field}`) : getErrorMessage(e)
}

onMounted(load)
</script>

<style scoped>
.mine { margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--line); }
.mine h3 { margin: 0 0 4px; font-size: 18px; }
.hint { color: var(--ink-3); font-size: 13px; }
.kinds { margin: 14px 0 6px; padding: 0; list-style: none; }
.kinds li { display: grid; grid-template-columns: minmax(0, 1fr) auto 190px; align-items: center; gap: 8px 20px; padding: 12px 0; border-bottom: 1px solid var(--line); }
.what b, .what small { display: block; }
.what small { color: var(--ink-3); font-size: 13px; }
.bell, .quiet { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; }
.bell input, .quiet input { width: 18px; height: 18px; accent-color: var(--ivy); }
.mail span, .field span { display: block; margin-bottom: 4px; color: var(--ink-3); font-size: 12.5px; font-weight: 600; }
.input { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.times { display: grid; grid-template-columns: repeat(2, minmax(0, 240px)); gap: 14px; margin: 14px 0 6px; }
.foot { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 14px; }
.saved { color: var(--moss); font-weight: 600; }
.error { color: var(--rose-ink); }
@media (max-width: 640px) {
  .kinds li { grid-template-columns: 1fr; }
}
</style>
