<template>
  <StdStage v-if="page" :page="page" :lang="lang" :code="code" @opened="opened = true" />
  <InvitationLanguageSwitch v-if="page && !opened" />
  <main v-if="!page" class="std-state">
    <p v-if="state === 'loading'" role="status">{{ t('common.loading') }}</p>
    <template v-else>
      <h1>{{ t(state === 'gone' ? 'std.goneTitle' : 'std.failedTitle') }}</h1>
      <p>{{ t(state === 'gone' ? 'std.goneText' : 'std.failedText') }}</p>
      <button v-if="state === 'failed'" type="button" class="std-state__again" @click="load">{{ t('std.again') }}</button>
      <a v-else :href="`/${lang}`">IvyEvents.mk</a>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import StdStage from '@/components/save-the-date/StdStage.vue'
import InvitationLanguageSwitch from '@/components/invitations/shared/InvitationLanguageSwitch.vue'
import { saveTheDateService } from '@/services/saveTheDate.service'

/**
 * What a guest opens (TD-19 §4.2): the page, or straight on to the invitation
 * once that one is out, so the link sent months ago is still the right one.
 */
const { t } = useI18n()
const route = useRoute()
const lang = computed(() => String(route.params.lang || 'mk'))
const code = computed(() => String(route.params.code || ''))
const page = ref(null)
const state = ref('loading')
const opened = ref(false)

async function load() {
  state.value = 'loading'
  try {
    const found = await saveTheDateService.open(code.value)
    if (found.invitationUrl) {
      window.location.replace(found.invitationUrl)
      return
    }
    page.value = found
  } catch (error) {
    const status = error?.status ?? error?.response?.status
    state.value = status === 404 || status === 410 ? 'gone' : 'failed'
  }
}
onMounted(load)
watch([page, lang], () => {
  if (page.value) document.title = t('std.title', { one: page.value.firstName, other: page.value.secondName })
}, { flush: 'post' })
</script>

<style scoped>
.std-state {
  min-height: 100svh;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 14px;
  padding: 24px;
  text-align: center;
  color: #1f2937;
  background: #fff;
}
.std-state h1 { font-size: 26px; }
.std-state a, .std-state__again {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  padding: 0 20px;
  border: 1px solid currentColor;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
</style>
