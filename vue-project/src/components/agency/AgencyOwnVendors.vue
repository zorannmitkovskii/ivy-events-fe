<template>
  <section class="card own" aria-labelledby="own-vendors">
    <div class="own__head">
      <div>
        <h2 id="own-vendors">{{ t('ownVendors.title') }}</h2>
        <p class="lede">{{ t('ownVendors.hint') }}</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-testid="own-vendor-add" @click="openForm(null)">+ {{ t('ownVendors.add') }}</button>
    </div>

    <p v-if="failed" class="own__empty" role="alert">
      {{ t('ownVendors.failed') }}
      <button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>
    </p>
    <template v-else-if="loaded">
      <div v-if="vendors.length" class="own__filters">
        <input v-model.trim="query" type="search" :placeholder="t('ownVendors.search')" :aria-label="t('ownVendors.search')" />
        <select v-model="type" :aria-label="t('agencyScreens.vendors.category')">
          <option value="">{{ t('ownVendors.anyType') }}</option>
          <option v-for="code in usedTypes" :key="code" :value="code">{{ typeLabel(code) }}</option>
        </select>
        <select v-model="city" :aria-label="t('ownVendors.city')">
          <option value="">{{ t('ownVendors.anyCity') }}</option>
          <option v-for="name in usedCities" :key="name" :value="name">{{ name }}</option>
        </select>
        <select v-model="show" :aria-label="t('ownVendors.show')">
          <option v-for="option in ['ACTIVE', 'FAVOURITE', 'ARCHIVED']" :key="option" :value="option">{{ t(`ownVendors.shown.${option}`) }}</option>
        </select>
      </div>
      <p v-if="problem" class="own__error" role="alert">{{ problem }}</p>

      <ul v-if="shown.length" class="own__list">
        <li v-for="vendor in shown" :key="vendor.id" class="own__row">
          <button
            type="button" class="own__star" :aria-pressed="vendor.favourite" :disabled="busy"
            :aria-label="t(vendor.favourite ? 'ownVendors.unfavourite' : 'ownVendors.favourite', { name: vendor.name })"
            @click="change(() => agencyVendorsService.favourite(vendor.id, !vendor.favourite))"
          >{{ vendor.favourite ? '★' : '☆' }}</button>
          <div class="own__what">
            <b>{{ vendor.name }}</b>
            <small>{{ [typeLabel(vendor.type), vendor.city].filter(Boolean).join(' · ') }}</small>
            <small v-if="vendor.contactName || vendor.phone || vendor.email" class="own__contact">
              <span v-if="vendor.contactName">{{ vendor.contactName }}</span>
              <a v-if="vendor.phone" :href="`tel:${vendor.phone.replace(/[^+\d]/g, '')}`">{{ vendor.phone }}</a>
              <a v-if="vendor.email" :href="`mailto:${vendor.email}`">{{ vendor.email }}</a>
            </small>
            <button v-if="ratedOf(vendor)" type="button" class="own__link own__rated" data-testid="own-vendor-rating" @click="ratingsOf = vendor">
              {{ t('vendorRating.sum', { average: decimal(ratedOf(vendor).average), count: ratedOf(vendor).count }) }}, {{ period(ratedOf(vendor)) }}
            </button>
            <small v-if="vendor.note" class="own__note">{{ vendor.note }}</small>
            <small v-if="vendor.profile">
              <router-link :to="profileTo(vendor.profile)">{{ t('ownVendors.profile', { name: vendor.profile.name }) }}</router-link>
            </small>
            <small v-if="standing(vendor)" data-testid="own-vendor-standing">{{ t(`partnership.${standing(vendor)}`) }}</small>
          </div>
          <div class="own__actions">
            <button type="button" class="own__link" :aria-label="t('vendorPrices.title', { name: vendor.name })" data-testid="own-vendor-prices" @click="pricesOf = vendor">{{ t('vendorPrices.open') }}</button>
            <button v-if="vendor.profile && !vendor.archived && !LIVE.includes(standing(vendor))" type="button" class="own__link" :disabled="busy" data-testid="own-vendor-invite" @click="invite(vendor)">{{ t('partnership.invite') }}</button>
            <button v-if="LIVE.includes(standing(vendor))" type="button" class="own__link" :disabled="busy" data-testid="own-vendor-end" @click="endWith(vendor)">{{ t(standing(vendor) === 'INVITED' ? 'partnership.withdraw' : 'partnership.end') }}</button>
            <button v-if="!vendor.archived" type="button" class="own__link" :disabled="busy" @click="openForm(vendor)">{{ t('ownVendors.edit') }}</button>
            <button type="button" class="own__link" :disabled="busy" @click="change(() => agencyVendorsService.archive(vendor.id, !vendor.archived))">
              {{ t(vendor.archived ? 'ownVendors.restore' : 'ownVendors.archive') }}
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="own__empty">{{ t(vendors.length ? 'ownVendors.noMatch' : 'ownVendors.none') }}</p>
    </template>

    <VendorPricesDialog :vendor="pricesOf" :may-change="isOwner || holds('agency:finance')" @close="pricesOf = null" />

    <VendorRatingsDialog :vendor="ratingsOf" :summary="ratingsOf && ratedOf(ratingsOf)" @close="ratingsOf = null" />

    <BaseModal :open="formOpen" :title="t(editing ? 'ownVendors.edit' : 'ownVendors.add')" @close="formOpen = false">
      <form id="own-vendor-form" class="own-form" novalidate @submit.prevent="save">
        <label class="wide"><span>{{ t('ownVendors.name') }}</span>
          <input id="own-name" v-model.trim="form.name" type="text" maxlength="160" :disabled="busy" :aria-invalid="tried && !form.name" />
          <small v-if="tried && !form.name" class="own__error">{{ t('ownVendors.needName') }}</small>
        </label>
        <label><span>{{ t('agencyScreens.vendors.category') }}</span>
          <select id="own-type" v-model="form.type" :disabled="busy" :aria-invalid="tried && !form.type">
            <option value="" disabled>{{ t('ownVendors.pickType') }}</option>
            <option v-for="code in typeCodes" :key="code" :value="code">{{ typeLabel(code) }}</option>
          </select>
          <small v-if="tried && !form.type" class="own__error">{{ t('ownVendors.needType') }}</small>
        </label>
        <label><span>{{ t('ownVendors.city') }}</span><input v-model.trim="form.city" type="text" maxlength="100" :disabled="busy" /></label>
        <label><span>{{ t('ownVendors.contact') }}</span><input v-model.trim="form.contactName" type="text" maxlength="160" autocomplete="off" :disabled="busy" /></label>
        <label><span>{{ t('ownVendors.phone') }}</span><input v-model.trim="form.phone" type="tel" maxlength="40" autocomplete="off" :disabled="busy" /></label>
        <label class="wide"><span>{{ t('ownVendors.email') }}</span>
          <input id="own-email" v-model.trim="form.email" type="email" maxlength="200" autocomplete="off" :disabled="busy" :aria-invalid="tried && !emailOk" />
          <small v-if="tried && !emailOk" class="own__error">{{ t('crm.form.needEmail') }}</small>
        </label>
        <label class="wide"><span>{{ t('ownVendors.note') }}</span><textarea v-model.trim="form.note" rows="3" maxlength="2000" :disabled="busy"></textarea></label>
        <p v-if="form.vendorId" class="wide own__linked">
          {{ t('ownVendors.linked', { name: linkedName }) }}
          <button type="button" class="own__link" :disabled="busy" @click="form.vendorId = null">{{ t('ownVendors.unlink') }}</button>
        </p>
        <p class="wide own__private">{{ t('ownVendors.private') }}</p>
        <p v-if="problem" class="wide own__error" role="alert">{{ problem }}</p>
      </form>
      <template #footer>
        <button type="button" class="dialog-btn" :disabled="busy" @click="formOpen = false">{{ t('common.cancel') }}</button>
        <button type="submit" form="own-vendor-form" class="dialog-btn dialog-btn--main" :disabled="busy">{{ t('ownVendors.save') }}</button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/**
 * The people this agency works with, on Ivy or not (AG-83). Private: a public
 * profile can be linked, but nothing written here is ever sent to it.
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import VendorPricesDialog from '@/components/agency/VendorPricesDialog.vue'
import VendorRatingsDialog from '@/components/agency/VendorRatingsDialog.vue'
import { dayText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { usePrivileges } from '@/composables/usePrivileges'
import { readableVendorType } from '@/enums/VendorType.js'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { vendorRatingsService } from '@/services/vendorRatings.service'
import { getErrorMessage } from '@/services/apiError'

defineProps({ typeCodes: { type: Array, default: () => [] } })
const emit = defineEmits(['changed'])
const { t, locale } = useI18n()
const route = useRoute()

const { isOwner } = useAgencyRole()
const { holds } = usePrivileges()
const pricesOf = ref(null)
const ratingsOf = ref(null)
const ratings = ref([])
const vendors = ref([])
const loaded = ref(false)
const failed = ref(false)
const busy = ref(false)
const problem = ref('')
const query = ref('')
const type = ref('')
const city = ref('')
const show = ref('ACTIVE')

const typeLabel = (code) => (code ? t(`vendorType.${code}`, readableVendorType(code)) : '')
const usedTypes = computed(() => [...new Set(vendors.value.map((vendor) => vendor.type))])
/** "Скопје" and "скопје " are one place. */
const usedCities = computed(() => {
  const seen = new Map()
  for (const { city: name } of vendors.value) if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name)
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
})
const shown = computed(() => vendors.value.filter((vendor) =>
  vendor.archived === (show.value === 'ARCHIVED')
  && (show.value !== 'FAVOURITE' || vendor.favourite)
  && (!type.value || vendor.type === type.value)
  && (!city.value || vendor.city?.toLowerCase() === city.value.toLowerCase())
  && (!query.value || [vendor.name, vendor.contactName, vendor.note, vendor.phone, vendor.email]
    .some((text) => text?.toLowerCase().includes(query.value.toLowerCase())))))

const profileTo = (profile) => ({
  name: 'VendorProfile',
  params: { lang: route.params.lang || 'mk', category: String(profile.type || 'all').toLowerCase(), slug: profile.slug },
})

const ratedOf = (vendor) => ratings.value.find((one) => one.vendorId === vendor.id)
const decimal = (n) => Number(n).toLocaleString(locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const period = ({ from, to }) => [...new Set([from, to])].map((day) => dayText(day, locale.value)).join(' – ')

const LIVE = ['INVITED', 'ACCEPTED']
const partnerships = ref([])
const standing = (vendor) => partnerships.value.find((one) => one.agencyVendorId === vendor.id)?.status

async function invite(vendor) {
  if (await confirmDialog(t('partnership.confirmInvite', { name: vendor.profile.name }))) await change(() => agencyVendorsService.invite(vendor.id))
}

async function endWith(vendor) {
  if (await confirmDialog(t('partnership.confirmEnd', { name: vendor.name }), { danger: true })) await change(() => agencyVendorsService.endPartnership(vendor.id))
}

async function load() {
  try {
    partnerships.value = await agencyVendorsService.partnerships().catch(() => [])
    vendors.value = await agencyVendorsService.list()
    failed.value = false
    loaded.value = true
    emit('changed', vendors.value.map((vendor) => vendor.vendorId).filter(Boolean))
  } catch {
    failed.value = true
  }
}

async function change(action) {
  busy.value = true
  problem.value = ''
  try {
    await action()
    await load()
    return true
  } catch (failure) {
    problem.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

const EMPTY = { name: '', type: '', city: '', contactName: '', phone: '', email: '', note: '', favourite: false, vendorId: null }
const form = reactive({ ...EMPTY })
const formOpen = ref(false)
const editing = ref(null)
const linkedName = ref('')
const tried = ref(false)
const emailOk = computed(() => !form.email || /^[^\s@]+@[^\s@]+$/.test(form.email))

function openForm(vendor) {
  editing.value = vendor
  for (const field of Object.keys(EMPTY)) form[field] = vendor?.[field] ?? EMPTY[field]
  linkedName.value = vendor?.profile?.name || vendor?.name || ''
  tried.value = false
  problem.value = ''
  formOpen.value = true
}

/** From a public card: what is public is filled in, the rest is the agency's to write. */
function addFrom(profile) {
  openForm(null)
  Object.assign(form, { name: profile.name, type: profile.type || '', city: profile.city || '', vendorId: profile.id })
  linkedName.value = profile.name
}

async function save() {
  if (busy.value) return
  tried.value = true
  if (!form.name || !form.type || !emailOk.value) {
    document.getElementById(!form.name ? 'own-name' : !form.type ? 'own-type' : 'own-email')?.focus()
    return
  }
  if (await change(() => agencyVendorsService.save(editing.value?.id, { ...form }))) formOpen.value = false
}

onMounted(async () => {
  load()
  ratings.value = await vendorRatingsService.all().catch(() => [])
})
defineExpose({ addFrom })
</script>

<style scoped src="./agency-panels.css"></style>

<style scoped>
.own { margin-bottom: 16px; }
.own h2 { margin: 0; font-size: 19px; }
.own__head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; }
.own__filters { display: flex; flex-wrap: wrap; gap: 10px; margin: 12px 0; }
.own__filters > * { flex: 1 1 150px; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 14px; }
.own__list { margin: 0; padding: 0; list-style: none; }
.own__row { display: flex; align-items: flex-start; gap: 10px; padding: 12px 0; border-top: 1px solid var(--line); }
.own__star { flex: none; min-width: 44px; min-height: 44px; border: 0; background: none; color: var(--gold-deep); font-size: 20px; line-height: 1; cursor: pointer; }
.own__what { display: grid; flex: 1; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.own__what small { color: var(--ink-3); font-size: 13px; }
.own__what a { color: inherit; text-decoration: underline; }
.own__contact { display: flex; flex-wrap: wrap; gap: 2px 10px; }
.own__note { white-space: pre-line; }
.own__actions { display: flex; flex: none; flex-wrap: wrap; justify-content: flex-end; gap: 0 12px; }
.own__link { min-height: 44px; padding: 0; border: 0; background: none; color: var(--ivy, inherit); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.own__rated { justify-self: start; text-align: left; }
.own__empty { margin: 10px 0 0; color: var(--ink-3); font-size: 13px; }
.own__error { margin: 0; color: #a4312a; font-size: 14px; }
.own-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
.own-form .wide { grid-column: 1 / -1; }
.own-form label { display: grid; }
.own-form label > span { margin-bottom: 6px; font-weight: 600; font-size: 14px; }
.own-form input, .own-form select, .own-form textarea { width: 100%; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.own-form textarea { padding: 10px 12px; resize: vertical; }
.own-form [aria-invalid='true'] { border-color: #a4312a; }
.own-form p { margin: 0; font-size: 14px; }
.own__private { opacity: 0.8; }
.dialog-btn { min-height: 44px; padding: 0 20px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.dialog-btn--main { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
.dialog-btn:disabled { opacity: 0.6; cursor: default; }
@media (max-width: 520px) {
  .own-form { grid-template-columns: minmax(0, 1fr); }
  .own__row { flex-wrap: wrap; }
  .own__actions { width: 100%; justify-content: flex-start; padding-left: 54px; }
}
</style>
