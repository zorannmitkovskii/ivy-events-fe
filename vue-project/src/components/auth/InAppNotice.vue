<template>
  <div class="in-app" data-testid="in-app-notice">
    <p>{{ where.app ? t('auth.inApp.title', { app: where.app }) : t('auth.inApp.titleAny') }}</p>
    <p v-if="hasDraft()" data-testid="in-app-draft">{{ t('auth.inApp.draft') }}</p>
    <a v-if="where.android" class="btn btn-primary" :href="androidBrowserLink(address)" data-testid="in-app-open">{{ t('auth.inApp.open') }}</a>
    <button v-else type="button" class="btn btn-primary" data-testid="in-app-open" @click="copy">{{ t('auth.inApp.open') }}</button>
    <button v-if="where.android" type="button" class="btn btn-ghost" data-testid="in-app-copy" @click="copy">{{ t('auth.inApp.copy') }}</button>
    <p v-if="copied" role="status" data-testid="in-app-copied">{{ t(where.android ? 'auth.inApp.copiedAndroid' : 'auth.inApp.copiedIos') }}</p>
    <p v-else-if="failed" role="status">{{ t('auth.inApp.byHand') }} <input :value="address" readonly :aria-label="t('auth.inApp.copy')" @focus="$event.target.select()" /></p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { hasDraft } from '@/store/invitationDraft.store'
import { addressForBrowser, androidBrowserLink } from '@/utils/inAppBrowser'

/** @prop where what `inAppBrowser()` found */
defineProps({ where: { type: Object, required: true } })
const { t } = useI18n()
const route = useRoute()
// Follows the address: the kind of account and the package are changed on this same page.
const address = computed(() => addressForBrowser(route?.fullPath && window.location.href))
const copied = ref(false)
const failed = ref(false)

async function copy() {
  try {
    await navigator.clipboard.writeText(address.value)
    copied.value = true
  } catch {
    failed.value = true // these browsers may refuse it: the address is then shown
  }
}
</script>

<style scoped>
.in-app { display: grid; gap: 10px; padding: 14px; border-radius: 12px; background: var(--mist); font-size: 16px; line-height: 1.5; color: var(--ink); }
.in-app p { margin: 0; }
.in-app .btn { justify-content: center; min-height: 44px; }
.in-app input { width: 100%; margin-top: 8px; padding: 10px; font-size: 16px; color: var(--ink); background: var(--paper); border: 1px solid var(--line); border-radius: 8px; }
</style>
