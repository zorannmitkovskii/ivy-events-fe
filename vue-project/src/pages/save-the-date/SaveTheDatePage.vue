<template>
  <SitePage :sticky-cta="false">
    <section class="page-hero">
      <div class="wrap">
        <h1>{{ t('saveTheDate.title') }}</h1>
        <p class="lead">{{ t('saveTheDate.lead') }}</p>
        <p class="std-same" data-testid="std-same">{{ t('saveTheDate.same') }} {{ t('saveTheDate.free') }}</p>
      </div>
    </section>

    <section class="section std-section">
      <div class="wrap">
        <p v-if="notice" class="std-notice" role="status" data-testid="std-notice">{{ notice }}</p>
        <p v-if="failure" class="std-failure" role="alert" data-testid="std-failure">{{ failure }}</p>

        <p v-if="!signedIn" class="std-hint">
          {{ t('saveTheDate.haveOne') }}
          <router-link :to="{ name: 'login', params: { lang }, query: { redirect: `/${lang}/save-the-date` } }" data-testid="std-have-one">{{ t('saveTheDate.signIn') }}</router-link>
        </p>

        <!-- The ones already shared -->
        <SaveTheDateList v-if="pages.length" v-model:pages="pages" :lang="lang" :weddings="weddings" @edit="edit" @said="notice = $event" @failed="failure = $event" @removed="removed" />

        <p v-if="!editing && full" class="std-notice" data-testid="std-full">{{ t('saveTheDate.full') }}</p>
        <button v-else-if="pages.length && !writing" type="button" class="btn btn-ghost" data-testid="std-another" @click="another">{{ t('saveTheDate.another') }}</button>

        <div v-if="writing" ref="editor" class="std-grid">
          <form class="std-form" novalidate data-testid="std-form" @submit.prevent="share">
            <h2 v-if="editing">{{ t('saveTheDate.editTitle') }}</h2>
            <fieldset>
              <legend>{{ t('saveTheDate.fields.design') }}</legend>
              <div class="std-designs">
                <label v-for="design in STD_DESIGNS" :key="design.id" class="std-design" :class="{ on: form.design === design.id }">
                  <input v-model="form.design" type="radio" name="std-design" :value="design.id" />
                  <img :src="`/thumbnails/${design.id}.webp`" alt="" loading="lazy" width="120" height="160" />
                  <span>{{ nameOf(design.id) }}</span>
                  <small>{{ t(`saveTheDate.opens.${design.opens}`) }}</small>
                </label>
              </div>
            </fieldset>

            <fieldset>
              <legend>{{ t('saveTheDate.fields.about') }}</legend>
              <div v-for="field in FIELDS" :key="field" class="std-field">
                <label :for="`std-${field}`">{{ t(`saveTheDate.fields.${field}`) }}</label>
                <input v-if="field === 'date'" id="std-date" v-model="form.date" type="date" :min="today" v-bind="aria(field)" />
                <textarea v-else-if="field === 'message'" id="std-message" v-model="form.message" rows="3" :maxlength="STD_LIMITS.message" :placeholder="t('std.sentence')" v-bind="aria(field)"></textarea>
                <input v-else :id="`std-${field}`" v-model="form[field]" type="text" autocomplete="off" :maxlength="STD_LIMITS[field]" :placeholder="t(`saveTheDate.placeholders.${field}`)" v-bind="aria(field)" />
                <small v-if="field === 'date' && dateMoved" class="std-hint">{{ t('saveTheDate.dateMoved') }}</small>
                <small v-if="errors[field]" :id="`std-${field}-error`" class="std-error">{{ t(`saveTheDate.errors.${errors[field]}`) }}</small>
              </div>
              <label class="std-check">
                <input v-model="form.reminders" type="checkbox" data-testid="std-reminders" />
                <span>{{ t('saveTheDate.fields.reminders') }}</span>
              </label>
            </fieldset>

            <div v-if="askAccount" class="std-account" role="group" :aria-label="t('saveTheDate.account.title')" data-testid="std-account">
              <h3 ref="accountTitle" tabindex="-1">{{ t('saveTheDate.account.title') }}</h3>
              <p>{{ t('saveTheDate.account.text') }}</p>
              <div class="std-buttons">
                <button type="button" class="btn btn-primary" data-testid="std-signup" @click="toAccount('signup')">{{ t('saveTheDate.account.signup') }}</button>
                <button type="button" class="btn btn-ghost" data-testid="std-login" @click="toAccount('login')">{{ t('saveTheDate.account.login') }}</button>
              </div>
            </div>
            <div v-else class="std-buttons">
              <button type="submit" class="btn btn-primary" :disabled="busy" data-testid="std-share">{{ t(editing ? 'saveTheDate.save' : 'saveTheDate.share') }}</button>
              <button v-if="editing || pages.length" type="button" class="btn btn-ghost" @click="stopWriting">{{ t('common.cancel') }}</button>
            </div>
            <p class="std-hint" data-testid="std-terms">{{ t('saveTheDate.free') }} {{ t('saveTheDate.same') }} {{ t('saveTheDate.sameWhen') }}</p>
          </form>

          <div class="std-preview">
            <h2>{{ t('saveTheDate.preview') }}</h2>
            <div class="std-phone" data-testid="std-preview">
              <StdStage :key="`${form.design}-${replays}`" :page="shown" :lang="lang" />
            </div>
            <button type="button" class="std-text" @click="replays++">{{ t('saveTheDate.replay') }}</button>
          </div>
        </div>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import SaveTheDateList from '@/components/save-the-date/SaveTheDateList.vue'
import StdStage from '@/components/save-the-date/StdStage.vue'
import { useDesignName } from '@/composables/useDesignName'
import { trackStep } from '@/composables/useSiteAnalytics'
import { isAuthenticated } from '@/services/auth.service'
import { eventsService } from '@/services/events.service'
import { saveTheDateService } from '@/services/saveTheDate.service'
import { getErrorMessage } from '@/services/apiError'
import { todayInSkopje } from '@/utils/gift'
import {
  STD_DESIGNS, STD_LIMITS, STD_OPEN_AT_ONCE, emptyStd, forgetStdDraft, keepStdDraft, readStdDraft, stdProblems,
} from '@/utils/saveTheDate'

/**
 * Making a free "Save the Date" (TD-19 §5). Everything can be tried without an
 * account: what is typed stays in this browser, and an account is asked for
 * only when the link is wanted.
 */
const FIELDS = ['firstName', 'secondName', 'date', 'city', 'message']
const EXAMPLE = {
  mk: ['Ана', 'Марко', 'Скопје'], sq: ['Arta', 'Dritan', 'Tetovë'], en: ['Ana', 'Marko', 'Skopje'],
}

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => String(route.params.lang || 'mk'))
const designName = useDesignName()
const nameOf = (id) => designName(id) || id
const today = todayInSkopje()
const signedIn = isAuthenticated()

const draft = readStdDraft()
const form = reactive(draft?.form || emptyStd(lang.value))
const requestId = ref(draft?.requestId || crypto.randomUUID())
const pages = ref([])
const weddings = ref([])
const editing = ref(null)
const writing = ref(true)
const askAccount = ref(false)
const tried = ref(false)
const refused = ref({})
const busy = ref(false)
const notice = ref('')
const failure = ref('')
const replays = ref(0)
const editor = ref(null)
const accountTitle = ref(null)

const errors = computed(() => (tried.value ? { ...refused.value, ...problems() } : {}))
const full = computed(() => pages.value.filter((page) => page.open).length >= STD_OPEN_AT_ONCE)
const dateMoved = computed(() => editing.value && form.date && form.date !== editing.value.date)

/** The example couple stands in for what is not typed yet. */
const shown = computed(() => {
  const [one, other, city] = EXAMPLE[lang.value] || EXAMPLE.mk
  return {
    design: form.design, message: form.message.trim(),
    firstName: form.firstName.trim() || one, secondName: form.secondName.trim() || other, city: form.city.trim() || city,
    date: form.date || `${Number(today.slice(0, 4)) + 1}-09-18`,
  }
})

/** A page whose day has passed may still have its words corrected. */
function problems() {
  const found = stdProblems(form, today)
  if (editing.value?.date === form.date) delete found.date
  return found
}

function aria(field) {
  return { 'aria-invalid': errors.value[field] ? 'true' : undefined, 'aria-describedby': errors.value[field] ? `std-${field}-error` : undefined }
}

let started = !!draft
let quiet = false
watch(form, () => {
  refused.value = {}
  if (editing.value || quiet) return
  keepStdDraft({ ...form }, requestId.value)
  if (!started) { started = true; trackStep('std_started') }
}, { deep: true })

async function load() {
  if (!isAuthenticated()) return
  try {
    pages.value = await saveTheDateService.mine() || []
    if (pages.value.length && !readStdDraft()) writing.value = false
    if (pages.value.some((page) => page.open && !page.eventId)) {
      const all = await eventsService.getAll()
      const list = Array.isArray(all) ? all : all?.data || all?.content || []
      weddings.value = list.filter((event) => event.categoryType === 'WEDDING')
    }
    // "Edit" on the dashboard leads here.
    const asked = pages.value.find((page) => page.id === route.query.edit && !page.blocked)
    if (asked) edit(asked)
  } catch (error) {
    failure.value = getErrorMessage(error)
  }
}
onMounted(load)

async function run(action) {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  notice.value = ''
  try {
    await action()
  } catch (error) {
    if (error?.validationErrors) {
      const known = Object.entries(error.validationErrors).filter(([field]) => FIELDS.includes(field))
      refused.value = Object.fromEntries(known)
      if (known.length) return
    }
    failure.value = getErrorMessage(error)
  } finally {
    busy.value = false
  }
}

async function share() {
  tried.value = true
  const wrong = FIELDS.find((field) => problems()[field])
  if (wrong) {
    await nextTick()
    document.getElementById(`std-${wrong}`)?.focus()
    return
  }
  if (!isAuthenticated()) {
    askAccount.value = true
    await nextTick()
    accountTitle.value?.focus()
    return
  }
  await run(async () => {
    const sent = { ...form, lang: editing.value?.lang || lang.value }
    const saved = editing.value
      ? await saveTheDateService.update(editing.value.id, sent)
      : await saveTheDateService.create(sent, requestId.value)
    replace(saved)
    if (!editing.value) {
      forgetStdDraft()
      trackStep('std_shared')
    }
    const said = t(editing.value ? 'saveTheDate.saved' : 'saveTheDate.ready')
    stopWriting()
    notice.value = said
    window.scrollTo({ top: 0, behavior: 'smooth' })
  })
}

function replace(page) {
  pages.value = pages.value.some((other) => other.id === page.id)
    ? pages.value.map((other) => (other.id === page.id ? page : other)) : [page, ...pages.value]
}

function toAccount(where) {
  keepStdDraft({ ...form }, requestId.value, true)
  router.push({ name: where, params: { lang: lang.value }, query: { redirect: `/${lang.value}/save-the-date` } })
}

/** The form as it was before an edit, or empty for the next one. */
function fillForm(values) {
  Object.assign(form, emptyStd(lang.value), values)
  tried.value = false
  refused.value = {}
}

function stopWriting() {
  editing.value = null
  askAccount.value = false
  const kept = readStdDraft()
  requestId.value = kept?.requestId || crypto.randomUUID()
  // Not a change by the couple: the draft is not written again.
  quiet = true
  fillForm(kept?.form || {})
  nextTick(() => { quiet = false })
  writing.value = !pages.value.length
}

async function another() {
  notice.value = ''
  writing.value = true
  await nextTick()
  editor.value?.scrollIntoView({ behavior: 'smooth' })
}

async function edit(page) {
  notice.value = ''
  editing.value = page
  const { design, firstName, secondName, date, city, message, reminders } = page
  fillForm({ design, firstName, secondName, date, city, message: message || '', reminders, lang: page.lang })
  writing.value = true
  await nextTick()
  editor.value?.scrollIntoView({ behavior: 'smooth' })
}

function removed(page) {
  if (editing.value?.id === page.id || !pages.value.length) stopWriting()
}
</script>

<style src="@/components/save-the-date/save-the-date.css"></style>
