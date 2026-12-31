<template>
  <div class="templates">
    <p class="quiet">{{ t('messageTemplates.intro') }}</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="!desk && !error" role="status">{{ t('common.loading') }}</p>
    <template v-if="desk && sheet">
      <div class="picks">
        <label><span>{{ t('messageTemplates.which') }}</span>
          <select v-model="kind" :disabled="busy" data-testid="template-kind"><option v-for="one in KINDS" :key="one" :value="one">{{ t(`messageTemplates.kind.${one}`) }}</option></select></label>
        <label><span>{{ t('agencyScreens.settings.language') }}</span>
          <select v-model="lang" :disabled="busy" data-testid="template-lang"><option v-for="one in LANGUAGES" :key="one" :value="one">{{ t(`agencyScreens.settings.languages.${one}`) }}</option></select></label>
      </div>
      <p class="state" data-testid="template-state">{{ t(`messageTemplates.state.${state}`) }}<template v-if="sheet.publishedAt"> · {{ momentText(sheet.publishedAt, locale) }}</template></p>

      <form @submit.prevent="save">
        <label><span>{{ t('messageTemplates.subject') }}</span><input v-model="form.subject" maxlength="200" :disabled="busy" data-testid="template-subject" /></label>
        <label><span>{{ t('messageTemplates.body') }}</span><textarea ref="area" v-model="form.body" rows="9" maxlength="4000" :disabled="busy" data-testid="template-body"></textarea></label>
        <div role="group" :aria-label="t('messageTemplates.places')" class="places">
          <span>{{ t('messageTemplates.places') }}</span>
          <button v-for="name in sheet.variables" :key="name" type="button" class="place" :disabled="busy" @click="put(name)">{{ t(`messageTemplates.place.${name}`) }}</button>
        </div>
        <p v-if="unknown.length" class="err" role="alert" data-testid="template-unknown">{{ t('messageTemplates.unknown', { names: unknown.join(', ') }) }}</p>

        <section class="example" :aria-label="t('messageTemplates.example')">
          <small>{{ t('messageTemplates.example') }}</small>
          <b data-testid="example-subject">{{ filled(form.subject, example) }}</b>
          <p>{{ filled(form.body, example) }}</p>
        </section>

        <div class="acts">
          <button type="submit" class="btn btn-ghost btn-sm" :disabled="busy || !typed || !usable" data-testid="template-save">{{ t('messageTemplates.save') }}</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy || !usable || !(typed || sheet.changed)" data-testid="template-publish" @click="publish">{{ t('messageTemplates.publish') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy || typed" data-testid="template-test" @click="tryOut">{{ t('messageTemplates.test') }}</button>
          <button v-if="sheet.own" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="drop">{{ t('messageTemplates.drop') }}</button>
        </div>
        <p v-if="done" class="ok" role="status">{{ done }}</p>
      </form>
      <p class="quiet">{{ t('messageTemplates.fallback', { language: t(`agencyScreens.settings.languages.${desk.language}`) }) }}</p>
    </template>
  </div>
</template>

<script setup>
/** The agency's own wording, by kind and language. A draft reaches nobody until it is published (AG-116). */
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { crmService } from '@/services/crm.service'
import { filled, placesIn } from '@/utils/messageText'

const KINDS = ['INQUIRY', 'OFFER', 'APPROVAL', 'APPOINTMENT', 'DEADLINE']
const LANGUAGES = ['mk', 'sq', 'en']
const { t, locale } = useI18n()

const desk = ref(null)
const kind = ref('INQUIRY')
const lang = ref('mk')
const form = reactive({ subject: '', body: '' })
const area = ref(null)
const busy = ref(false)
const error = ref('')
const done = ref('')

const sheet = computed(() => desk.value?.sheets.find((one) => one.kind === kind.value && one.lang === lang.value))
const example = computed(() => desk.value?.examples[lang.value] ?? {})
const typed = computed(() => Boolean(sheet.value) && (form.subject !== sheet.value.text.subject || form.body !== sheet.value.text.body))
const unknown = computed(() => placesIn(`${form.subject}\n${form.body}`).filter((name) => !sheet.value.variables.includes(name)))
const usable = computed(() => form.subject.trim() && form.body.trim() && !unknown.value.length)
const state = computed(() => (!sheet.value.own ? 'IVY' : !sheet.value.publishedAt ? 'DRAFT' : sheet.value.changed ? 'CHANGED' : 'LIVE'))

watch(sheet, (now) => { if (now) Object.assign(form, now.text) })
watch([kind, lang], () => { done.value = error.value = '' })

onMounted(() => run(async () => {
  desk.value = (await crmService.messageTemplates()).data
  lang.value = desk.value.language
}))

async function run(work, said = '') {
  if (busy.value) return
  busy.value = true
  error.value = done.value = ''
  try {
    await work()
    done.value = said
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

const keep = async () => { desk.value = (await crmService.writeMessageTemplate(kind.value, lang.value, { ...form })).data }
const save = () => run(keep, t('messageTemplates.saved'))

async function publish() {
  if (!await confirmDialog(t('messageTemplates.askPublish'), { confirmLabel: t('messageTemplates.publish') })) return
  await run(async () => {
    if (typed.value) await keep()
    desk.value = (await crmService.publishMessageTemplate(kind.value, lang.value)).data
  }, t('messageTemplates.published'))
}

async function drop() {
  if (!await confirmDialog(t('messageTemplates.askDrop'), { confirmLabel: t('messageTemplates.drop'), danger: true })) return
  await run(async () => { desk.value = (await crmService.dropMessageTemplate(kind.value, lang.value)).data })
}

const tryOut = () => run(() => crmService.testMessageTemplate(kind.value, lang.value), t('messageTemplates.tested'))

async function put(name) {
  const at = area.value?.selectionStart ?? form.body.length
  form.body = `${form.body.slice(0, at)}{${name}}${form.body.slice(area.value?.selectionEnd ?? at)}`
  await nextTick()
  area.value?.focus()
  area.value?.setSelectionRange(at + name.length + 2, at + name.length + 2)
}
</script>

<style scoped>
.templates, form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.templates p { margin: 0; overflow-wrap: anywhere; }
.picks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
label { display: grid; gap: 6px; }
label > span, .places > span { font-size: 13.5px; font-weight: 600; }
input, select, textarea { width: 100%; min-width: 0; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
textarea { resize: vertical; }
.places, .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.place { min-height: 40px; padding: 0 14px; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
.example { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--line); border-radius: 12px; }
.example p { white-space: pre-line; }
.state { font-weight: 600; }
.quiet, small { color: var(--ink-3); font-size: 13.5px; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
.ok { color: var(--moss); font-weight: 600; }
@media (max-width: 520px) { .picks { grid-template-columns: minmax(0, 1fr); } }
</style>
