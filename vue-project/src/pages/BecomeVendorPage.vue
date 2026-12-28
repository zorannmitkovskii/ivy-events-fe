<template>
  <AuthShell business="vendor">
    <p class="tag">{{ t('vendorJoin.option') }}</p>
    <h1 class="title">{{ t('auth.signup.vendor.title') }}</h1>
    <p class="subtitle">{{ t('vendorJoin.subtitle') }}</p>

    <p v-if="error" class="error" role="alert" data-testid="become-vendor-error">{{ error }}</p>

    <BusinessIntro role="vendor" signed-in />

    <form class="become-form" @submit.prevent="submit">
      <h2>{{ t('auth.signup.partBusiness') }}</h2>
      <VendorBasicsFields v-model="basics" />
      <ButtonMain
        :label="t('vendorJoin.start')"
        variant="main"
        class="cta"
        type="submit"
        :loading="busy"
        :disabled="busy || !vendorBasicsComplete(basics)"
      />
    </form>

    <button type="button" class="back" @click="leave">{{ t('vendorJoin.back') }}</button>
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
import { useVendorProfile } from '@/composables/useVendorProfile'
import { homeForCurrentUser } from '@/router/landing'
import { hasRole } from '@/services/auth.service'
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
const error = ref(route.query.retry ? t('vendorJoin.retry') : '')

/** Somebody who already has a vendor profile has nothing to open. */
onMounted(async () => {
  if (!hasRole('VENDOR') && !hasRole('VENDOR_MEMBER')) return
  if (await useVendorProfile().load().catch(() => null)) router.replace(`/${lang}/vendor/home`)
})

async function submit() {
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
