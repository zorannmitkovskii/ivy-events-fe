<template>
  <div class="page" data-testid="invitation-saved">
    <PublishCallout heading-tag="h1" :category="category" :title="t('publishStep.savedTitle')">
      <router-link v-if="previewTo" class="btn btn-ghost" :to="previewTo" data-testid="saved-preview">{{ t('publishStep.preview') }}</router-link>
      <router-link v-if="editTo" class="btn btn-ghost" :to="editTo" data-testid="saved-edit">{{ t('publishStep.edit') }}</router-link>
    </PublishCallout>
    <router-link class="saved-later" :to="overviewTo" data-testid="saved-later">{{ t('publishStep.later') }}</router-link>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PublishCallout from '@/components/dashboard/overview/PublishCallout.vue'
import { eventsService } from '@/services/events.service'
import { onboardingStore } from '@/store/onboarding.store'
import { canOfferPublish } from '@/utils/publishStep'
import { designOfEvent } from '@/utils/invitationEditorLink'

/**
 * After "Save" in the editor, while the invitation is still a draft: it is
 * saved, and publishing is the next step. An event with nothing to publish
 * (already live, a gallery, an agency's) goes on to its overview.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')
const overviewTo = computed(() => ({ name: 'dashboard.overview', params: { lang: lang.value } }))

const design = ref('')
const category = ref('')
const invitation = (query) => design.value
  ? { path: `/${lang.value}/invitations/${design.value}`, query: { ...query, eventId: onboardingStore.eventId } }
  : null
const previewTo = computed(() => invitation({ preview: '1' }))
const editTo = computed(() => invitation({ edit: 'true' }))

onMounted(async () => {
  if (!onboardingStore.eventId) return router.replace(overviewTo.value)
  let event
  try {
    const res = await eventsService.getById(onboardingStore.eventId)
    event = res?.data || res || {}
  } catch {
    // The save itself was confirmed; without the details only the links go.
    return
  }
  if (!canOfferPublish({ status: event.status, category: event.categoryType || event.category })) {
    router.replace(overviewTo.value)
    return
  }
  design.value = designOfEvent(event)
  category.value = event.categoryType || event.category || 'WEDDING'
})
</script>

<style scoped>
.saved-later {
  display: inline-block;
  padding: 8px 0;
  color: var(--ink-2, #4b5a52);
  text-decoration: underline;
}
</style>
