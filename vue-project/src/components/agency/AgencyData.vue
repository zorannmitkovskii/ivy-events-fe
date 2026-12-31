<template>
  <div>
    <section data-testid="agency-retention">
      <h3>{{ t('agencyData.keepTitle') }}</h3>
      <p class="hint">{{ t('agencyData.keepHint') }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="done" role="status">{{ done }}</p>
      <article v-for="term in terms" :key="term.kind" class="record" :data-testid="`keep-${term.kind}`">
        <h4>{{ t(`agencyData.kind.${term.kind}.name`) }}</h4>
        <p class="hint">{{ t(`agencyData.kind.${term.kind}.from`) }}</p>
        <p class="hint">{{ term.months == null ? t('agencyData.notConfirmed') : t('agencyData.confirmed', { months: term.months, name: term.confirmedBy || '—', day: day(term.confirmedAt) }) }}</p>
        <form class="acts" @submit.prevent="look(term.kind)">
          <label>{{ t('agencyData.months') }}<input v-model.number="months[term.kind]" type="number" min="6" max="120" required /></label>
          <button type="submit" class="btn btn-ghost btn-sm" :disabled="busy">{{ t('agencyData.preview') }}</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy || !valid(months[term.kind]) || months[term.kind] === term.months" @click="confirm(term.kind)">{{ t('agencyData.confirm') }}</button>
        </form>
        <div v-if="shown?.kind === term.kind" class="look" role="region" :aria-label="t('agencyData.preview')">
          <p>{{ t('agencyData.before', { day: day(shown.before) }) }}</p>
          <template v-for="part in ['due', 'kept']" :key="part">
            <h5>{{ t(`agencyData.${part}`, { n: shown[part].length }) }}</h5>
            <ul v-if="shown[part].length" class="list" tabindex="0">
              <li v-for="item in shown[part]" :key="item.id">{{ item.name || '—' }}
                <small>{{ [item.about, day(item.date), item.reason && t(`agencyData.reason.${item.reason}`)].filter(Boolean).join(' · ') }}</small></li>
            </ul>
          </template>
          <p v-if="shown.months !== term.months" class="hint">{{ t('agencyData.confirmFirst') }}</p>
          <button v-else-if="shown.due.length" type="button" class="btn btn-ghost btn-sm error" :disabled="busy" @click="clean">{{ t('agencyData.clean', { n: shown.due.length }) }}</button>
        </div>
      </article>
    </section>

    <section data-testid="agency-exports">
      <h3>{{ t('agencyData.exportTitle') }}</h3>
      <p class="hint">{{ t('agencyData.exportHint') }}</p>
      <form @submit.prevent="approve">
        <div class="choices">
          <label v-for="one in SECTIONS" :key="one"><input v-model="chosen" type="checkbox" :value="one" />{{ t(`agencyData.section.${one}`) }}</label>
        </div>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !chosen.length">{{ t('agencyData.approve') }}</button>
      </form>
      <article v-for="one in exports" :key="one.id" class="record">
        <b>{{ one.sections.map((section) => t(`agencyData.section.${section}`)).join(', ') }}</b>
        <p class="hint">{{ t('agencyData.askedBy', { name: one.requestedBy || '—', day: day(one.createdAt) }) }} ·
          {{ t(one.open ? 'agencyData.openUntil' : 'agencyData.closed', { day: day(one.expiresAt) }) }}</p>
        <button v-if="one.open" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="take(one)">{{ t('agencyData.take') }}</button>
      </article>
    </section>
  </div>
</template>

<script setup>
/**
 * Nothing is removed by itself: the owner confirms a term, sees what it covers and what stays
 * out of it, and only then removes the very rows on the screen (AG-123).
 */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { agencyDataService } from '@/services/agencyData.service'
import { getErrorMessage } from '@/services/apiError'
import { formatDay } from '@/utils/agencyFormat.js'

const SECTIONS = ['CLIENTS', 'REQUESTS', 'OFFERS', 'EVENTS', 'VENDORS', 'SERVICES']
/** Only a suggestion in the field; it holds nothing until the owner confirms it. */
const SUGGESTED_MONTHS = 24

const { t, locale } = useI18n()
const day = (value) => formatDay(value, locale.value)
const valid = (value) => Number.isInteger(value) && value >= 6 && value <= 120

const terms = ref([])
const months = reactive({})
const shown = ref(null)
const exports = ref([])
const chosen = ref([...SECTIONS])
const busy = ref(false)
const error = ref('')
const done = ref('')

async function run(work) {
  busy.value = true
  error.value = ''
  done.value = ''
  try {
    await work()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function applyTerms(found) {
  terms.value = found ?? []
  for (const term of terms.value) months[term.kind] ??= term.months ?? SUGGESTED_MONTHS
}
onMounted(() => run(async () => {
  applyTerms(await agencyDataService.terms())
  exports.value = await agencyDataService.exports() ?? []
}))

const look = (kind) => run(async () => { shown.value = await agencyDataService.preview(kind, months[kind]) })
const confirm = (kind) => run(async () => {
  applyTerms(await agencyDataService.confirm(kind, months[kind]))
  shown.value = await agencyDataService.preview(kind, months[kind])
})

async function clean() {
  const { kind, due } = shown.value
  if (!(await confirmDialog(t('agencyData.cleanSure', { n: due.length }), { danger: true, confirmLabel: t('agencyData.clean', { n: due.length }) }))) return
  await run(async () => {
    const { removed } = await agencyDataService.clean(kind, due.map((one) => one.id))
    shown.value = null
    done.value = t('agencyData.cleaned', { n: removed })
  })
}

const approve = () => run(async () => { exports.value = await agencyDataService.approve(chosen.value) })
const take = (one) => run(async () => {
  saveBlob(await agencyDataService.file(one.id), 'agency-data.zip')
})
</script>

<style scoped>
h3 { margin: 0 0 4px; font-size: 18px; }
section + section { margin-top: 30px; }
.hint { color: var(--ink-3); font-size: 13px; }
.record { padding: 16px 0; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
.record h4 { margin: 0; font-size: 16px; }
.acts { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-top: 10px; }
.acts label { color: var(--ink-3); font-size: 12.5px; font-weight: 600; }
.acts input, .acts select, textarea { display: block; min-height: 44px; margin-top: 4px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.acts input { width: 110px; }
textarea { width: 100%; max-width: 560px; }
.list { max-height: 300px; margin: 8px 0; padding: 0; overflow-y: auto; list-style: none; }
.list li { padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.list small { display: block; color: var(--ink-3); font-size: 12.5px; }
.look { margin-top: 12px; padding: 14px; border-radius: 12px; background: var(--mist-2); }
.look h5 { margin: 10px 0 0; font-size: 14px; }
.error { color: var(--rose-ink); }
.choices { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 10px 0; }
.choices label { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 14px; }
</style>
