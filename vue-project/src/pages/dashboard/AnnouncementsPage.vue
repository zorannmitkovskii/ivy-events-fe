<template>
  <div class="dash-page announcements">
    <PageHeader :title="t('announcements.title')" :subtitle="t('announcements.subtitle')" />

    <p v-if="notPublic" class="s-card s-card-pad" role="status" data-testid="announce-closed">
      {{ t('announcements.notPublic') }}
      <router-link :to="{ name: 'dashboard.invitation-links', params: { lang: locale } }">{{ t('announcements.toLinks') }}</router-link>
    </p>

    <form class="s-card s-card-pad composer" novalidate @submit.prevent="look">
      <div v-for="code in [main, ...extra]" :key="code" class="words">
        <label><span>{{ t('announcements.newTitle') }} ({{ t(`guestMail.lang.${code}`) }})<template v-if="code === main"> *</template></span>
          <input :id="`announce-title-${code}`" v-model="words[code].title" type="text" maxlength="200" />
        </label>
        <label><span>{{ t('announcements.newBody') }} ({{ t(`guestMail.lang.${code}`) }})</span>
          <textarea v-model="words[code].body" rows="3" maxlength="4000"></textarea>
        </label>
      </div>
      <div v-if="missing.length" class="line">
        <button v-for="code in missing" :key="code" type="button" class="link" @click="extra.push(code)">+ {{ t('announcements.addLanguage', { language: t(`guestMail.lang.${code}`) }) }}</button>
      </div>
      <p v-if="missing.length" class="hint">{{ t('announcements.languageHint') }}</p>
      <label><span>{{ t('announcements.audience') }}</span>
        <select id="announce-audience" v-model="audience">
          <option v-for="option in AUDIENCES" :key="option" :value="option">{{ t(`announcements.audience${option}`) }}</option>
        </select>
      </label>
      <label class="check"><input v-model="urgent" type="checkbox" data-testid="announce-urgent" /> {{ t('announcements.byEmail') }}</label>
      <p class="hint">{{ t('announcements.byEmailHint') }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn btn-primary" type="submit" :disabled="busy">{{ t('announcements.look') }}</button>
    </form>

    <p v-if="failed" class="error" role="alert">{{ failed }} <button type="button" class="link" @click="load">{{ t('directory.retry') }}</button></p>

    <ul v-if="items.length" class="list">
      <li v-for="item in items" :key="item.id" class="s-card s-card-pad" data-testid="announcement">
        <div class="line">
          <b>{{ item.title }}</b>
          <span v-for="mark in marks(item)" :key="mark" class="badge">{{ mark }}</span>
        </div>
        <p v-if="item.body" class="said">{{ item.body }}</p>
        <p v-if="item.notifiedAt" class="hint" data-testid="announce-outcome">{{ outcomeText(item) }}</p>
        <div class="line">
          <button v-if="isLive(item) && item.outcome?.failed" type="button" class="link" :disabled="busy" data-testid="announce-retry" @click="retry(item)">{{ t('guestMail.retry', { n: item.outcome.failed }) }}</button>
          <button v-if="!item.withdrawnAt" type="button" class="link" :disabled="busy" @click="withdraw(item)">{{ t('announcements.withdraw') }}</button>
        </div>
      </li>
    </ul>
    <EmptyState v-else-if="loaded" tone="no-results" :title="t('announcements.empty')" />

    <BaseModal :open="!!preview" :title="t('announcements.lookTitle')" @close="preview = null">
      <div v-if="preview" class="look">
        <p>{{ t('announcements.who', { audience: t(`announcements.audience${audience}`), n: preview.recipients }) }}</p>
        <MailPreview v-if="urgent" :preview="preview" />
        <template v-else>
          <p>{{ t('announcements.onlyPage') }}</p>
          <b>{{ words[main].title }}</b>
          <p class="said">{{ words[main].body }}</p>
        </template>
        <p v-if="urgent && !preview.open" class="error" role="alert">{{ t('announcements.notPublic') }}</p>
        <p v-if="problem" class="error" role="alert">{{ problem }}</p>
      </div>
      <template #footer>
        <ButtonMain variant="outline" type="button" @click="preview = null">{{ t('announcements.back') }}</ButtonMain>
        <ButtonMain variant="main" type="button" :disabled="busy || (urgent && !preview?.open)" data-testid="announce-publish" @click="publish">
          {{ urgent ? t('announcements.publishAndSend', { n: preview?.withEmail ?? 0 }) : t('announcements.publish') }}
        </ButtonMain>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
/** Short news for the guests: read before it is published, and mailed only when asked for (AG-102). */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MailPreview from '@/components/dashboard/guests/MailPreview.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useAuthUser } from '@/composables/useAuthUser'
import { announcementsService } from '@/services/announcements.service'
import { getErrorMessage } from '@/services/apiError'
import { eventsService } from '@/services/events.service'

const AUDIENCES = ['EVERYONE', 'CONFIRMED', 'AWAITING_REPLY', 'VIP']
const LANGUAGES = ['mk', 'sq', 'en']

const { t, locale } = useI18n()
const { eventId: currentEventId } = useAuthUser()
const eventId = currentEventId.value
const unwrap = (response) => response?.data ?? response ?? null

const event = ref(null)
const items = ref([])
const loaded = ref(false)
const busy = ref(false)
const failed = ref('')
const error = ref('')
const problem = ref('')
const preview = ref(null)

const extra = ref([])
const words = reactive(Object.fromEntries(LANGUAGES.map((code) => [code, { title: '', body: '' }])))
const audience = ref('EVERYONE')
const urgent = ref(false)

/** Read by everybody whose language has no text of its own. */
const main = computed(() => (LANGUAGES.includes(event.value?.lang) ? event.value.lang : 'mk'))
const missing = computed(() => LANGUAGES.filter((code) => code !== main.value && !extra.value.includes(code)))
const notPublic = computed(() => !!event.value && (event.value.status !== 'ACTIVE' || !!event.value.cancelledAt))

const draft = computed(() => {
  const other = extra.value.filter((code) => code !== main.value)
  const of = (field) => Object.fromEntries(other.filter((code) => words[code][field].trim()).map((code) => [code, words[code][field].trim()]))
  return { title: words[main.value].title.trim(), body: words[main.value].body.trim(), titleI18n: of('title'), bodyI18n: of('body'), audience: audience.value, urgent: urgent.value }
})

onMounted(async () => {
  load()
  event.value = await eventsService.getById(eventId).then(unwrap).catch(() => null)
})

async function load() {
  try {
    items.value = unwrap(await announcementsService.list(eventId)) || []
    failed.value = ''
    loaded.value = true
  } catch (failure) {
    failed.value = getErrorMessage(failure)
  }
}

async function run(where, action) {
  if (busy.value) return
  busy.value = true
  where.value = ''
  try {
    await action()
  } catch (failure) {
    where.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function look() {
  if (!draft.value.title) {
    error.value = t('announcements.needTitle')
    document.getElementById(`announce-title-${main.value}`)?.focus()
    return
  }
  problem.value = ''
  return run(error, async () => { preview.value = unwrap(await announcementsService.preview(eventId, draft.value)) })
}

const publish = () => run(problem, async () => {
  await announcementsService.publish(eventId, draft.value)
  preview.value = null
  extra.value = []
  LANGUAGES.forEach((code) => Object.assign(words[code], { title: '', body: '' }))
  urgent.value = false
  await load()
})

const withdraw = (item) => run(failed, async () => {
  await announcementsService.withdraw(eventId, item.id)
  await load()
})

const retry = (item) => run(failed, async () => {
  await announcementsService.retry(eventId, item.id)
  await load()
})

// The same questions the server asks, only to mark a row; the server decides what guests see.
const isScheduled = (item) => !!item.publishAt && new Date(item.publishAt) > new Date()
const isExpired = (item) => !!item.expiresAt && new Date(item.expiresAt) <= new Date()
const isLive = (item) => !item.withdrawnAt && !isScheduled(item) && !isExpired(item)

const marks = (item) => [
  t(`announcements.audience${item.audience}`),
  item.withdrawnAt ? t('announcements.withdrawn') : isScheduled(item) ? t('announcements.scheduled') : isExpired(item) ? t('announcements.expired') : '',
].filter(Boolean)

const outcomeText = ({ mailsSent = 0, outcome = {} }) => [
  t('guestMail.sent', { n: mailsSent }),
  outcome.waiting && t('guestMail.waiting', { n: outcome.waiting }),
  outcome.failed && t('guestMail.failed', { n: outcome.failed }),
  outcome.skipped && t('guestMail.skipped', { n: outcome.skipped }),
].filter(Boolean).join(' · ')
</script>

<style scoped>
.announcements { display: grid; gap: 16px; }
.announcements p { margin: 0; }
.announcements a { text-decoration: underline; }
.composer { display: grid; gap: 14px; justify-items: start; }
.composer > *, .words > * { max-width: 100%; }
.words { display: grid; gap: 12px; width: 100%; }
label { display: grid; gap: 6px; width: 100%; font-size: 14px; }
label > span { font-weight: 600; }
input[type='text'], textarea, select { width: 100%; min-width: 0; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.check { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 600; }
.check input { flex: none; width: 20px; height: 20px; }
.hint { font-size: 14px; opacity: 0.85; }
.error { color: var(--rose-ink, #a4312a); font-size: 14px; font-weight: 600; }
.line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; min-width: 0; overflow-wrap: anywhere; }
.badge { padding: 2px 10px; border: 1px solid var(--line, #ddd); border-radius: 999px; font-size: 13px; }
.said { white-space: pre-line; overflow-wrap: anywhere; }
.list { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.list li { display: grid; gap: 6px; }
.look { display: grid; gap: 12px; }
.look p { margin: 0; }
.link { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; font-weight: 600; text-decoration: underline; cursor: pointer; }
</style>
