<template>
  <AuthShell business="vendor">
    <!-- An account that already works for a vendor is never shown the form while
         we look, nor when the look fails: filling it in again opens nothing (VS-08). -->
    <p v-if="existing === 'checking'" class="subtitle" role="status">{{ t('common.loading') }}</p>
    <div v-else-if="existing === 'failed'" role="alert" data-testid="become-vendor-unknown">
      <p class="error">{{ t('vendorJoin.checkFailed') }}</p>
      <ButtonMain :label="t('vendorJoin.checkAgain')" variant="main" class="cta" @click="findExisting" />
    </div>
    <div v-else-if="!has.intake" data-testid="become-vendor-closed">
      <h1 class="title">{{ t('vendorJoin.closedTitle') }}</h1>
      <p class="subtitle">{{ t('vendorJoin.closedText') }}</p>
      <button type="button" class="back" @click="leave">{{ t('vendorJoin.back') }}</button>
    </div>
    <template v-else>
    <p class="tag">{{ t('vendorJoin.option') }}</p>
    <h1 class="title">{{ t('auth.signup.vendor.title') }}</h1>
    <p class="subtitle">{{ t('vendorJoin.subtitle') }}</p>

    <p v-if="error" class="error" role="alert" data-testid="become-vendor-error">{{ error }}</p>

    <BusinessIntro role="vendor" signed-in />

    <form ref="form" class="become-form" novalidate @submit.prevent="submit">
      <h2>{{ t('auth.signup.partBusiness') }}</h2>
      <VendorBasicsFields v-model="basics" :checked="checked" />
      <ButtonMain
        :label="t('vendorJoin.start')"
        variant="main"
        class="cta"
        type="submit"
        :loading="busy"
        :disabled="busy"
      />
    </form>

    <button type="button" class="back" @click="leave">{{ t('vendorJoin.back') }}</button>
    </template>
  </AuthShell>
</template>

<script setup>
/**
 * "Become a vendor" for somebody who already has an account: a couple with a
 * business, a Google sign-up that skipped the form, or a signup whose last
 * step failed. The account keeps everything it had.
 */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import BusinessIntro from '@/components/auth/BusinessIntro.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import VendorBasicsFields from '@/components/vendor/VendorBasicsFields.vue'
import { usePublicContent } from '@/composables/usePublicContent'
import { useVendorProfile } from '@/composables/useVendorProfile'
import { homeForCurrentUser } from '@/router/landing'
import { hasRole } from '@/services/auth.service'
import { focusFirstWrong } from '@/utils/focusFirstWrong'
import { getErrorMessage } from '@/services/apiError'
import {
  clearVendorDraft, emptyVendorBasics, pendingVendorDraft, startVendor, vendorBasicsComplete,
} from '@/services/vendorOnboarding.service'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = route.params.lang || 'mk'

const { name, type, city, phone } = pendingVendorDraft() ?? emptyVendorBasics()
const basics = ref({ name, type, city, phone })
const busy = ref(false)
const form = ref(null)
const checked = ref(false)
const error = ref(route.query.retry ? t('vendorJoin.retry') : '')

const worksForAVendor = () => hasRole('VENDOR') || hasRole('VENDOR_MEMBER')
/** checking · failed · null: nothing found, the form is theirs to fill in */
const existing = ref(worksForAVendor() ? 'checking' : null)

const { has, loadSurfaces } = usePublicContent()
onMounted(findExisting)
onMounted(loadSurfaces)

/** Somebody who already has a vendor profile has nothing to open. */
async function findExisting() {
  if (!worksForAVendor()) return
  existing.value = 'checking'
  try {
    if (!(await useVendorProfile().load())) {
      existing.value = null
      return
    }
    // What was typed for a second one would ask again at the next sign-in.
    clearVendorDraft()
    await router.replace(`/${lang}/vendor/home`)
  } catch {
    existing.value = 'failed'
  }
}

async function submit() {
  if (busy.value) return
  checked.value = true
  if (!vendorBasicsComplete(basics.value)) {
    focusFirstWrong(form.value)
    return
  }
  busy.value = true
  error.value = ''
  try {
    await startVendor(basics.value, lang)
    await router.replace(`/${lang}/vendor/home`)
  } catch (e) {
    error.value = getErrorMessage(e, { 409: t('vendorJoin.conflict'), 429: t('vendorJoin.tooMany') })
  } finally {
    busy.value = false
  }
}

/** Not now: the draft is dropped, or the next sign-in would come back here. */
function leave() {
  clearVendorDraft()
  router.push(homeForCurrentUser(lang))
}
</script>

<style scoped>
.become-form {
  display: grid;
  gap: 16px;
  margin-top: 20px;
}

.become-form h2 {
  margin: 0;
  font-size: 22px;
}

.cta {
  width: 100%;
}

.error {
  margin: 16px 0 0;
  color: var(--danger, #a3271f);
  font-size: 14px;
}

.back {
  margin-top: 16px;
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--ink-2);
  text-decoration: underline;
  cursor: pointer;
}
</style>
