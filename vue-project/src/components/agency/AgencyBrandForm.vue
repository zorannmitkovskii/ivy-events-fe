<template>
  <form class="brand-form" @submit.prevent="save">
    <p v-if="loaded && !allowed" class="wide note" data-testid="brand-locked">{{ t('agencyBrand.locked') }}</p>
    <label class="field"><span>{{ t('agencyScreens.settings.senderName') }}</span><input v-model="brand.senderName" maxlength="120" :disabled="!editable" /></label>
    <label class="field"><span>{{ t('agencyScreens.settings.replyTo') }}</span><input v-model="brand.replyToEmail" type="email" maxlength="200" :disabled="!editable" /></label>

    <div class="field wide">
      <span>{{ t('agencyBrand.logo') }}</span>
      <div class="logo-row">
        <label v-if="editable" class="btn btn-ghost btn-sm pick">
          {{ uploading ? t('agencySite.editor.uploading') : t('agencySite.editor.upload') }}
          <input type="file" accept="image/png,image/jpeg" :disabled="uploading" data-testid="brand-logo" @change="pick" />
        </label>
        <button v-if="editable && brand.logoKey" type="button" class="btn btn-ghost btn-sm" data-testid="brand-logo-remove" @click="removeLogo">{{ t('agencyBrand.removeLogo') }}</button>
        <small>{{ t(brand.logoKey ? 'agencyBrand.logoHint' : 'agencyBrand.noLogo') }}</small>
      </div>
    </div>

    <label v-for="field in COLOURS" :key="field" class="field color"><span>{{ t(`agencyBrand.${field}`) }}</span><input v-model="brand[field]" type="color" :disabled="!editable" /></label>

    <section class="wide" :aria-label="t('agencyBrand.preview')">
      <h3>{{ t('agencyBrand.preview') }}</h3>
      <div class="grounds">
        <div v-for="ground in grounds" :key="ground.key" class="ground" :style="{ background: ground.background, color: ground.text }" :data-testid="`brand-${ground.key}`">
          <small>{{ t(`agencyBrand.${ground.key}`) }}</small>
          <AgencyMark class="mark" :logo="logoUrl" :name="name" />
          <p>{{ t('agencyBrand.sample') }}</p>
          <i :style="{ background: brand.accentColor }"></i>
          <b class="sample-button" :style="{ background: brand.primaryColor, color: textOn(brand.primaryColor) }">{{ t('agencyBrand.sampleButton') }}</b>
        </div>
      </div>
      <ul v-if="warnings.length" class="warnings" role="status" data-testid="brand-warnings">
        <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
      </ul>
    </section>
    <section class="wide" data-testid="brand-where">
      <h3>{{ t('agencyBrand.where.title') }}</h3>
      <ul class="where">
        <li v-for="place in ['space', 'offers', 'messages']" :key="place">{{ t(`agencyBrand.where.${place}`) }}</li>
      </ul>
      <p class="quiet">{{ t('agencyBrand.where.rule') }}</p>
    </section>

    <div v-if="editable" class="field-row">
      <button type="submit" class="btn btn-primary btn-sm" :disabled="saving || uploading || !readable">{{ t('agencySettings.save') }}</button>
      <span v-if="saved" class="saved" role="status">{{ t('agencyScreens.settings.brandSaved') }}</span>
    </div>
    <p v-else-if="!isOwner" class="wide quiet">{{ t('agencyScreens.settings.ownerOnly') }}</p>
    <p v-if="error" class="wide error" role="alert">{{ error }}</p>
  </form>
</template>

<script setup>
/** The agency's logo and colours, seen on light and on dark before they are saved (AG-113). */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AgencyMark from '@/components/agency/AgencyMark.vue'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { checkContrast, textOn } from '@/composables/useBrandContrast'
import { getErrorMessage } from '@/services/apiError'
import { crmService } from '@/services/crm.service'

const COLOURS = ['primaryColor', 'accentColor', 'surfaceColor', 'textColor']
const DARK = { background: '#15201a', text: '#f3f1ea' }
/** A button or a line needs less contrast than words do. */
const MIN_SHAPE = 3

const { t } = useI18n()
const { isOwner } = useAgencyRole()

const brand = reactive({
  senderName: '', replyToEmail: '', logoKey: null,
  primaryColor: '#1f3d2b', accentColor: '#b08d57', surfaceColor: '#fdfbf7', textColor: '#1d1b18',
})
const logoUrl = ref(null)
const loaded = ref(false)
const allowed = ref(true)
const uploading = ref(false)
const saving = ref(false)
const saved = ref(false)
const error = ref('')

const editable = computed(() => isOwner.value && allowed.value)
const name = computed(() => brand.senderName || t('agencyBrand.yourAgency'))
const grounds = computed(() => [
  { key: 'light', background: brand.surfaceColor, text: brand.textColor },
  { key: 'dark', background: DARK.background, text: DARK.text },
])
const readable = computed(() => checkContrast(brand.textColor, brand.surfaceColor).passes)
const warnings = computed(() => [
  !readable.value && t('agencyBrand.weakText', { ratio: checkContrast(brand.textColor, brand.surfaceColor).ratio }),
  ...grounds.value.map((ground) => (checkContrast(brand.primaryColor, ground.background).ratio ?? 0) < MIN_SHAPE && t(`agencyBrand.weakPrimary.${ground.key}`)),
  ...grounds.value.map((ground) => (checkContrast(brand.accentColor, ground.background).ratio ?? 0) < MIN_SHAPE && t(`agencyBrand.weakAccent.${ground.key}`)),
].filter(Boolean))

const payloadOf = (response) => response?.data ?? response

function take(found) {
  if (!found) return
  for (const field of Object.keys(brand)) if (found[field] != null) brand[field] = found[field]
  brand.logoKey = found.logoKey ?? null
  logoUrl.value = found.logoUrl ?? null
  allowed.value = found.allowed !== false
}

onMounted(async () => {
  try {
    take(payloadOf(await crmService.branding()))
  } catch (e) {
    error.value = getErrorMessage(e)
  }
  loaded.value = true
  watch(brand, () => { saved.value = false })
})

async function pick(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  uploading.value = true
  error.value = ''
  try {
    const image = payloadOf(await crmService.uploadLogo(file))
    brand.logoKey = image.key
    logoUrl.value = image.url
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    uploading.value = false
  }
}

function removeLogo() {
  brand.logoKey = null
  logoUrl.value = null
}

async function save() {
  if (saving.value || !editable.value) return
  saving.value = true
  saved.value = false
  error.value = ''
  try {
    await crmService.saveBranding({ ...brand })
    saved.value = true
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.brand-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.wide, .field-row { grid-column: 1 / -1; }
.field { display: grid; align-content: start; gap: 6px; min-width: 0; }
.field > span { color: var(--ink-2); font-size: 13px; font-weight: 600; }
.field input:not([type="file"]) { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 16px; }
.field.color input { width: 72px; padding: 3px; }
.logo-row, .field-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.pick { position: relative; overflow: hidden; cursor: pointer; }
.pick input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.pick:focus-within { outline: 2px solid var(--ivy); outline-offset: 2px; }
.brand-form h3 { margin: 4px 0 10px; font-size: 16px; }
.grounds { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ground { display: grid; justify-items: start; gap: 10px; min-width: 0; padding: 18px; border: 1px solid var(--line); border-radius: 14px; }
.ground p { margin: 0; }
.ground i { width: 48px; height: 3px; }
.mark { font-size: 20px; }
.sample-button { padding: 10px 18px; border-radius: 999px; font-size: 14px; }
.warnings { display: grid; gap: 6px; margin: 12px 0 0; padding: 12px 12px 12px 30px; border: 1px solid var(--line); border-radius: 10px; font-size: 14px; }
.where { display: grid; gap: 6px; margin: 0 0 8px; padding-left: 20px; }
.note { margin: 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; }
.quiet, small { color: var(--ink-3); font-size: 13px; }
.ground small { color: inherit; }
.saved { color: var(--moss); font-weight: 600; }
.error { margin: 0; color: var(--rose-ink); }
@media (max-width: 640px) { .brand-form, .grounds { grid-template-columns: minmax(0, 1fr); } }
</style>
