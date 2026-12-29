<template>
  <SitePage :sticky-cta="false">
    <section class="page-hero">
      <div class="wrap">
        <h1 data-testid="gift-heading">{{ title }}</h1>
        <p v-if="text" class="lead" role="status" data-testid="gift-status">{{ text }}</p>
        <div v-if="phase === 'CANCELLED' || phase === 'missing'" class="row">
          <router-link class="btn btn-primary" :to="{ name: 'gift', params: { lang } }">{{ t(phase === 'missing' ? 'gift.link' : 'gift.manage.tryAgain') }}</router-link>
        </div>
        <div v-else-if="phase === 'slow' || phase === 'error'" class="row">
          <button type="button" class="btn btn-ghost" data-testid="gift-check-again" @click="start">{{ t('gift.manage.checkAgain') }}</button>
        </div>
      </div>
    </section>

    <section v-if="gift?.code" class="section gift-section">
      <div class="wrap gift-grid">
        <GiftCard
          :names="gift.recipientNames"
          :buyer="gift.buyerName"
          :message="gift.message || ''"
          :package-name="gift.packageName?.[gift.lang] || ''"
          :code="gift.code"
          :valid-until="gift.validUntil"
          :lang="gift.lang"
        />

        <div class="gift-side">
          <div class="gift-panel">
            <h2>{{ t('gift.manage.give') }}</h2>
            <div class="gift-buttons">
              <button type="button" class="btn btn-primary" :disabled="downloading" data-testid="gift-pdf" @click="download">{{ t('gift.manage.pdf') }}</button>
              <button type="button" class="btn btn-ghost" data-testid="gift-copy" @click="copyCode">{{ t('gift.manage.copy') }}</button>
            </div>
            <p class="gift-done" role="status">{{ copied }}</p>
            <p>{{ t('gift.manage.keep') }}</p>
          </div>

          <form v-if="gift.editable" class="gift-panel" novalidate data-testid="gift-edit" @submit.prevent="save(false)">
            <h2>{{ t('gift.manage.editTitle') }}</h2>
            <p data-testid="gift-delivery">{{ deliveryText }}</p>
            <GiftField id="recipientEmail" :label="t('gift.fields.coupleEmail')" :hint="t('gift.fields.coupleEmailHint')" :error="errorOf('recipientEmail')">
              <input id="recipientEmail" v-model="form.recipientEmail" type="email" maxlength="254" autocomplete="off" aria-describedby="recipientEmail-hint" />
            </GiftField>
            <GiftField id="message" :label="t('gift.fields.message')" :error="errorOf('message')">
              <textarea id="message" v-model="form.message" rows="4" maxlength="400"></textarea>
            </GiftField>
            <GiftField v-if="!gift.sentAt" id="sendOn" :label="t('gift.fields.sendOn')" :hint="t('gift.fields.sendOnHint')" :error="errorOf('sendOn')">
              <input id="sendOn" v-model="form.sendOn" type="date" :min="today" aria-describedby="sendOn-hint" />
            </GiftField>
            <div class="gift-buttons">
              <button type="submit" class="btn btn-primary" :disabled="saving" data-testid="gift-save">{{ t('gift.manage.save') }}</button>
              <button type="button" class="btn btn-ghost" :disabled="saving || !gift.resendsLeft" data-testid="gift-send" @click="save(true)">
                {{ t(gift.sentAt ? 'gift.manage.sendAgain' : 'gift.manage.sendNow') }}
              </button>
            </div>
            <small class="gift-hint">{{ t('gift.manage.left', { n: gift.resendsLeft }) }}</small>
            <p class="gift-done" role="status" data-testid="gift-saved">{{ saved }}</p>
            <p v-if="failure" class="gift-failure" role="alert">{{ failure }}</p>
          </form>

          <div class="gift-rules">
            <h3>{{ t('gift.manage.goodToKnow') }}</h3>
            <ul>
              <li>{{ t('gift.rules.higher') }}</li>
              <li>{{ t('gift.rules.lost') }}</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import GiftCard from '@/components/gift/GiftCard.vue'
import GiftField from '@/components/gift/GiftField.vue'
import { giftsService } from '@/services/gifts.service'
import { getErrorMessage } from '@/services/apiError'
import { copyText } from '@/utils/copyText'
import { giftDay, todayInSkopje } from '@/utils/gift'

/**
 * The buyer's page: whoever has the link has the card. After the bank it waits
 * here until the server confirms the payment; the address alone never says so.
 */
const EVERY_MS = 3000
const TRIES = 40

const { t, te } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const token = computed(() => String(route.params.token || ''))
const today = todayInSkopje()

const gift = ref(null)
/** loading, missing, error, slow, or the gift's own status. */
const phase = ref('loading')
let timer = null
let tries = 0

const title = computed(() => t(`gift.manage.title.${phase.value}`))
const text = computed(() => {
  const key = `gift.manage.text.${phase.value}`
  return te(key) ? t(key, { day: giftDay(gift.value?.validUntil), names: gift.value?.recipientNames || '' }) : ''
})

const deliveryText = computed(() => {
  const { recipientEmail: email, sentAt, sendOn } = gift.value
  if (sentAt) return t('gift.manage.sent', { day: giftDay(sentAt) })
  if (!email) return t('gift.manage.notSending')
  return sendOn && sendOn >= today ? t('gift.manage.willSend', { day: giftDay(sendOn) }) : t('gift.manage.sending')
})

// The address is the key: no page opened from here is told it.
const referrer = document.createElement('meta')
referrer.name = 'referrer'
referrer.content = 'strict-origin'

onMounted(() => {
  document.head.appendChild(referrer)
  start()
})
onBeforeUnmount(() => {
  referrer.remove()
  clearTimeout(timer)
})

function start() {
  tries = 0
  phase.value = 'loading'
  ask()
}

async function ask() {
  clearTimeout(timer)
  try {
    show(await giftsService.view(token.value))
    phase.value = gift.value.status
    if (gift.value.status !== 'WAITING_PAYMENT') return
    tries += 1
    if (tries >= TRIES) phase.value = 'slow'
    else timer = setTimeout(ask, EVERY_MS)
  } catch (error) {
    phase.value = (error?.status ?? error?.response?.status) === 404 ? 'missing' : 'error'
  }
}

/* ---- giving it ---- */
const copied = ref('')
const downloading = ref(false)

async function copyCode() {
  copied.value = (await copyText(gift.value.code)) ? t('gift.manage.copied') : ''
}

async function download() {
  downloading.value = true
  copied.value = ''
  try {
    const url = URL.createObjectURL(await giftsService.card(token.value))
    const link = document.createElement('a')
    link.href = url
    link.download = 'ivy-gift.pdf'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    copied.value = t('gift.manage.pdfFailed')
  } finally {
    downloading.value = false
  }
}

/* ---- correcting it ---- */
const form = reactive({ recipientEmail: '', message: '', sendOn: '' })
const errors = ref({})
const saving = ref(false)
const saved = ref('')
const failure = ref('')

function show(answer) {
  gift.value = answer
  form.recipientEmail = answer.recipientEmail || ''
  form.message = answer.message || ''
  form.sendOn = answer.sendOn || ''
}

function errorOf(field) {
  const reason = errors.value[field]
  if (!reason) return ''
  const own = `gift.errors.${field}.${reason}`
  return te(own) ? t(own) : t(`gift.errors.${te(`gift.errors.${reason}`) ? reason : 'invalid'}`)
}

async function save(sendNow) {
  saving.value = true
  errors.value = {}
  failure.value = ''
  saved.value = ''
  try {
    show(await giftsService.save(token.value, {
      recipientEmail: form.recipientEmail.trim() || null,
      message: form.message.trim() || null,
      sendOn: form.sendOn || null,
      sendNow,
    }))
    saved.value = t(sendNow ? 'gift.manage.savedSent' : 'gift.manage.saved')
  } catch (error) {
    const fields = error?.errorCode === 'BR_VALIDATION_FAILED' ? error.validationErrors || {} : {}
    if (fields.recipientEmail || fields.message || fields.sendOn) errors.value = fields
    else failure.value = fields.sendNow ? t('gift.manage.left', { n: 0 }) : getErrorMessage(error)
  } finally {
    saving.value = false
  }
}
</script>

<style src="@/components/gift/gift.css"></style>
