<template>
  <SitePage :sticky-cta="false">
    <section class="page-hero">
      <div class="wrap">
        <h1>{{ t('gift.title') }}</h1>
        <p class="lead">{{ t('gift.lead') }}</p>
      </div>
    </section>

    <section class="section gift-section">
      <div class="wrap">
        <p v-if="loading" class="gift-state">{{ t('common.loading') }}</p>

        <div v-else-if="!canBuy" class="gift-soon" data-testid="gift-soon">
          <h2>{{ t('gift.soon.title') }}</h2>
          <p>{{ t('gift.soon.text') }}</p>
          <router-link class="btn btn-ghost" :to="`/${lang}/designs`">{{ t('gift.soon.designs') }}</router-link>
        </div>

        <template v-else>
          <p v-if="!offer.salesOpen" class="gift-note" role="status" data-testid="gift-admin-only">{{ t('gift.adminOnly') }}</p>

          <div class="gift-grid">
            <form novalidate class="gift-form" @submit.prevent="pay">
              <fieldset>
                <legend>1. {{ t('gift.steps.package') }}</legend>
                <div class="gift-packs">
                  <label v-for="pack in offer.packages" :key="pack.type" class="gift-pack" :class="{ on: form.packageType === pack.type }">
                    <input v-model="form.packageType" type="radio" name="gift-package" :value="pack.type" />
                    <span class="gift-pack__name">{{ nameOf(pack) }}</span>
                    <span class="gift-pack__price">{{ giftMoney(pack.price, pack.currency, locale) }}</span>
                    <span class="gift-pack__what">{{ t(`gift.packs.${pack.type}`) }}</span>
                  </label>
                </div>
                <p class="gift-hint">{{ t('gift.higherHint') }}</p>
              </fieldset>

              <fieldset>
                <legend>2. {{ t('gift.steps.couple') }}</legend>
                <GiftField id="recipientNames" :label="t('gift.fields.names')" :error="errorOf('recipientNames')">
                  <input id="recipientNames" v-model="form.recipientNames" type="text" maxlength="120" autocomplete="off" :placeholder="t('gift.fields.namesPh')" v-bind="aria('recipientNames')" />
                </GiftField>
                <GiftField id="message" :label="t('gift.fields.message')" :hint="t('gift.fields.messageHint', { n: MESSAGE - form.message.length })" :error="errorOf('message')">
                  <textarea id="message" v-model="form.message" rows="4" :maxlength="MESSAGE" :placeholder="t('gift.fields.messagePh')" v-bind="aria('message', true)"></textarea>
                </GiftField>
                <GiftField id="cardLang" :label="t('gift.fields.lang')">
                  <select id="cardLang" v-model="form.lang">
                    <option value="mk">Македонски</option>
                    <option value="sq">Shqip</option>
                    <option value="en">English</option>
                  </select>
                </GiftField>
              </fieldset>

              <fieldset>
                <legend>3. {{ t('gift.steps.delivery') }}</legend>
                <div class="gift-choices">
                  <label><input v-model="delivery" type="radio" name="gift-delivery" value="self" /> <span>{{ t('gift.delivery.self') }}</span></label>
                  <label><input v-model="delivery" type="radio" name="gift-delivery" value="now" /> <span>{{ t('gift.delivery.now') }}</span></label>
                  <label><input v-model="delivery" type="radio" name="gift-delivery" value="day" /> <span>{{ t('gift.delivery.day') }}</span></label>
                </div>
                <GiftField v-if="delivery !== 'self'" id="recipientEmail" :label="t('gift.fields.coupleEmail')" :hint="t('gift.fields.coupleEmailHint')" :error="errorOf('recipientEmail')">
                  <input id="recipientEmail" v-model="form.recipientEmail" type="email" maxlength="254" autocomplete="off" v-bind="aria('recipientEmail', true)" />
                </GiftField>
                <GiftField v-if="delivery === 'day'" id="sendOn" :label="t('gift.fields.sendOn')" :hint="t('gift.fields.sendOnHint')" :error="errorOf('sendOn')">
                  <input id="sendOn" v-model="form.sendOn" type="date" :min="today" v-bind="aria('sendOn', true)" />
                </GiftField>
              </fieldset>

              <fieldset>
                <legend>4. {{ t('gift.steps.you') }}</legend>
                <GiftField id="buyerName" :label="t('gift.fields.yourName')" :hint="t('gift.fields.yourNameHint')" :error="errorOf('buyerName')">
                  <input id="buyerName" v-model="form.buyerName" type="text" maxlength="120" autocomplete="name" v-bind="aria('buyerName', true)" />
                </GiftField>
                <GiftField id="buyerEmail" :label="t('gift.fields.yourEmail')" :hint="t('gift.fields.yourEmailHint')" :error="errorOf('buyerEmail')">
                  <input id="buyerEmail" v-model="form.buyerEmail" type="email" maxlength="254" autocomplete="email" v-bind="aria('buyerEmail', true)" />
                </GiftField>
              </fieldset>

              <div class="gift-rules" data-testid="gift-rules">
                <h3>{{ t('gift.rules.title') }}</h3>
                <ul>
                  <li>{{ t('gift.rules.term', { n: offer.validMonths }) }}</li>
                  <li>{{ t('gift.rules.higher') }}</li>
                  <li>{{ t('gift.rules.lost') }}</li>
                  <li>{{ t('gift.rules.noRefund') }}</li>
                </ul>
                <router-link :to="`/${lang}/terms`">{{ t('gift.rules.terms') }}</router-link>
              </div>

              <div class="gift-pay">
                <p class="gift-total"><span>{{ t('gift.toPay') }}</span> <strong data-testid="gift-total">{{ giftMoney(chosen?.price, chosen?.currency, locale) }}</strong></p>
                <button type="submit" class="btn btn-primary" :disabled="paying" data-testid="gift-pay">
                  {{ paying ? t('cpay.redirecting') : t('gift.pay') }}
                </button>
              </div>
              <p v-if="failure" class="gift-failure" role="alert" data-testid="gift-failure">{{ failure }}</p>
            </form>

            <div class="gift-preview">
              <h2>{{ t('gift.preview') }}</h2>
              <GiftCard
                :names="form.recipientNames.trim()"
                :buyer="form.buyerName.trim()"
                :message="form.message.trim()"
                :package-name="chosen?.name?.[form.lang] || ''"
                :lang="form.lang"
              />
              <p class="gift-hint">{{ t('gift.previewHint') }}</p>
            </div>
          </div>
        </template>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import GiftCard from '@/components/gift/GiftCard.vue'
import GiftField from '@/components/gift/GiftField.vue'
import { useGiftOffer } from '@/composables/useGiftOffer'
import { giftsService } from '@/services/gifts.service'
import { getErrorMessage } from '@/services/apiError'
import { serverPrice } from '@/utils/prePublishCheck'
import { redirectToCpay } from '@/utils/redirectToCpay'
import { giftMoney, rememberGiftOrder, todayInSkopje } from '@/utils/gift'

/**
 * Buying an invitation package for somebody else (TD-21 §7), without an
 * account. The server decides the price and checks every field again; what is
 * typed stays in this tab, so a payment that did not go through is not a form
 * to fill in twice.
 */
const MESSAGE = 400
const DRAFT_KEY = 'gift:draft'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/
const FIELDS = ['recipientNames', 'message', 'recipientEmail', 'sendOn', 'buyerName', 'buyerEmail']

const { t, te, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const today = todayInSkopje()

const { offer, canBuy, load } = useGiftOffer()
const loading = ref(true)

const form = reactive({
  packageType: 'INV_PRO', recipientNames: '', message: '', lang: lang.value,
  recipientEmail: '', sendOn: '', buyerName: '', buyerEmail: '',
})
const delivery = ref('self')
const errors = ref({})
const failure = ref('')
const paying = ref(false)

const chosen = computed(() => offer.value?.packages.find((pack) => pack.type === form.packageType))
const nameOf = (pack) => pack.name?.[locale.value] || pack.name?.mk || ''

onMounted(async () => {
  readDraft()
  await load()
  if (canBuy.value && !chosen.value) form.packageType = offer.value.packages[0].type
  loading.value = false
})

/* ---- while gifts are not on sale the page is not a search result ---- */
watch([locale, offer], async () => {
  await nextTick()
  if (offer.value?.salesOpen || document.querySelector('meta[name="robots"]')) return
  const robots = document.createElement('meta')
  robots.name = 'robots'
  robots.content = 'noindex, follow'
  document.head.appendChild(robots)
}, { immediate: true, flush: 'post' })

/* ---- the draft ---- */
function readDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null')
    if (!draft) return
    for (const key of Object.keys(form)) if (typeof draft.form?.[key] === 'string') form[key] = draft.form[key]
    if (['self', 'now', 'day'].includes(draft.delivery)) delivery.value = draft.delivery
  } catch {
    // An unreadable draft is an empty form.
  }
}

watch([form, delivery], () => {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ form, delivery: delivery.value }))
  } catch {
    // No storage: the form still works.
  }
}, { deep: true })

/* ---- mistakes ---- */
function errorOf(field) {
  const reason = errors.value[field]
  if (!reason) return ''
  const own = `gift.errors.${field}.${reason}`
  return te(own) ? t(own) : t(`gift.errors.${te(`gift.errors.${reason}`) ? reason : 'invalid'}`)
}

function aria(field, hinted = false) {
  const wrong = Boolean(errors.value[field])
  const described = [hinted && `${field}-hint`, wrong && `${field}-error`].filter(Boolean).join(' ')
  return { 'aria-invalid': wrong ? 'true' : undefined, 'aria-describedby': described || undefined }
}

function check() {
  const found = {}
  if (!form.recipientNames.trim()) found.recipientNames = 'required'
  if (!form.buyerName.trim()) found.buyerName = 'required'
  if (!form.buyerEmail.trim()) found.buyerEmail = 'required'
  else if (!EMAIL.test(form.buyerEmail.trim())) found.buyerEmail = 'invalid'
  if (delivery.value !== 'self') {
    if (!form.recipientEmail.trim()) found.recipientEmail = 'required'
    else if (!EMAIL.test(form.recipientEmail.trim())) found.recipientEmail = 'invalid'
  }
  if (delivery.value === 'day') {
    if (!form.sendOn) found.sendOn = 'required'
    else if (form.sendOn < today) found.sendOn = 'past'
  }
  return found
}

async function show(found) {
  errors.value = found
  await nextTick()
  const first = FIELDS.find((field) => found[field])
  if (first) document.getElementById(first)?.focus()
}

watch(form, () => {
  if (Object.keys(errors.value).length) errors.value = check()
})

/* ---- paying ---- */
async function pay() {
  if (paying.value) return
  failure.value = ''
  const found = check()
  if (Object.keys(found).length) return show(found)
  errors.value = {}
  paying.value = true
  try {
    const started = await giftsService.checkout({
      packageType: form.packageType,
      amount: chosen.value.price,
      buyerName: form.buyerName.trim(),
      buyerEmail: form.buyerEmail.trim(),
      recipientNames: form.recipientNames.trim(),
      recipientEmail: delivery.value === 'self' ? null : form.recipientEmail.trim(),
      message: form.message.trim() || null,
      lang: form.lang,
      sendOn: delivery.value === 'day' ? form.sendOn : null,
    })
    rememberGiftOrder(started.reference, started.token, lang.value)
    redirectToCpay(started.redirect.paymentUrl, started.redirect.fields)
  } catch (error) {
    paying.value = false
    const price = error?.errorCode === 'CONFLICT_PRICE_CHANGED' ? serverPrice(error) : null
    if (price) {
      chosen.value.price = price.amount
      failure.value = t('gift.priceChanged', { amount: giftMoney(price.amount, price.currency, locale.value) })
      return
    }
    const fields = Object.fromEntries(Object.entries(error?.validationErrors || {}).filter(([key]) => FIELDS.includes(key)))
    if (error?.errorCode === 'BR_VALIDATION_FAILED' && Object.keys(fields).length) return show(fields)
    failure.value = getErrorMessage(error, { 429: t('gift.tooMany') })
  }
}
</script>

<style src="@/components/gift/gift.css"></style>
