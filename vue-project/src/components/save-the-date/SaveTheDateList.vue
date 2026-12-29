<template>
  <div class="std-list" data-testid="std-mine">
    <h2>{{ t('saveTheDate.mine') }}</h2>
    <article v-for="page in pages" :key="page.id" class="std-card" :data-testid="`std-${page.id}`">
      <div class="std-card__what">
        <h3>{{ page.firstName }} &amp; {{ page.secondName }}</h3>
        <p>{{ day(page.date) }} · {{ page.city }}</p>
        <p v-if="page.blocked" class="std-error">{{ t('saveTheDate.blocked') }}</p>
        <p v-else-if="!page.open" class="std-hint">{{ t('saveTheDate.over') }}</p>
        <p v-else-if="live(page)" class="std-hint">{{ t('saveTheDate.toInvitationNow') }}</p>
        <input v-if="page.open" class="std-link" readonly :value="linkOf(page)" :aria-label="t('saveTheDate.link')" @focus="$event.target.select()" />
      </div>
      <div class="std-buttons">
        <template v-if="page.open">
          <button type="button" class="btn btn-primary" data-testid="std-send" @click="send(page)">{{ t('saveTheDate.send') }}</button>
          <button type="button" class="btn btn-ghost" data-testid="std-copy" @click="copy(page)">{{ t('saveTheDate.copy') }}</button>
          <button v-if="page.eventId" type="button" class="btn btn-ghost" data-testid="std-open-invitation" @click="openInvitation(page)">{{ t('saveTheDate.openInvitation') }}</button>
          <button v-else type="button" class="btn btn-ghost" :disabled="busy" data-testid="std-make-invitation" @click="makeInvitation(page)">{{ t('saveTheDate.makeInvitation') }}</button>
        </template>
        <button v-if="!page.blocked" type="button" class="std-text" data-testid="std-edit" @click="$emit('edit', page)">{{ t('saveTheDate.edit') }}</button>
        <button type="button" class="std-text" data-testid="std-delete" @click="deleting = page">{{ t('saveTheDate.delete') }}</button>
      </div>
      <form v-if="page.open && !page.eventId && weddings.length" class="std-join" @submit.prevent="join(page)">
        <label :for="`join-${page.id}`">{{ t('saveTheDate.join') }}</label>
        <select :id="`join-${page.id}`" v-model="joined[page.id]" data-testid="std-join">
          <option value="">{{ t('saveTheDate.joinChoose') }}</option>
          <option v-for="event in weddings" :key="event.id" :value="event.id">{{ event.name }}</option>
        </select>
        <button type="submit" class="std-text" :disabled="busy || !joined[page.id]">{{ t('saveTheDate.joinButton') }}</button>
      </form>
    </article>

    <BaseModal :open="Boolean(deleting)" :title="t('saveTheDate.deleteTitle')" @close="deleting = null">
      <p>{{ t('saveTheDate.deleteText') }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="deleting = null">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-primary" :disabled="busy" data-testid="std-delete-yes" @click="remove">{{ t('saveTheDate.delete') }}</button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import { trackStep } from '@/composables/useSiteAnalytics'
import { getErrorMessage } from '@/services/apiError'
import { saveTheDateService } from '@/services/saveTheDate.service'
import { copyText } from '@/utils/copyText'
import { dateLocaleOf } from '@/utils/date'
import { invitationEditorRoute } from '@/utils/invitationEditorLink'
import { formatLocalDate } from '@/utils/localeDate'

/** The couple's own "Save the Date" pages, on their page and on the dashboard (TD-19 §5). */
const props = defineProps({ lang: { type: String, required: true }, weddings: { type: Array, default: () => [] } })
const pages = defineModel('pages', { type: Array, required: true })
const emit = defineEmits(['edit', 'said', 'failed', 'removed'])

const { t } = useI18n()
const router = useRouter()
const joined = reactive({})
const deleting = ref(null)
const busy = ref(false)

const live = (page) => ['ACTIVE', 'COMPLETED'].includes(page.eventStatus)
const linkOf = (page) => `${window.location.origin}/${page.lang}/std/${page.code}`
const day = (date) => formatLocalDate(new Date(`${date}T12:00:00`), dateLocaleOf(props.lang), { day: 'numeric', month: 'long', year: 'numeric' })
const replace = (page) => { pages.value = pages.value.map((other) => (other.id === page.id ? page : other)) }

async function run(action) {
  if (busy.value) return
  busy.value = true
  emit('failed', '')
  emit('said', '')
  try {
    await action()
  } catch (error) {
    deleting.value = null
    emit('failed', getErrorMessage(error))
  } finally {
    busy.value = false
  }
}

const remove = () => run(async () => {
  const page = deleting.value
  await saveTheDateService.remove(page.id)
  pages.value = pages.value.filter((other) => other.id !== page.id)
  deleting.value = null
  emit('removed', page)
  emit('said', t('saveTheDate.deleted'))
})

async function copy(page) {
  emit('said', await copyText(linkOf(page)) ? t('saveTheDate.copied') : linkOf(page))
}

/** The phone's own list of apps; the link is copied where there is none. */
async function send(page) {
  if (!navigator.share) return copy(page)
  try {
    await navigator.share({ title: t('std.title', { one: page.firstName, other: page.secondName }), url: linkOf(page) })
  } catch (error) {
    if (error?.name !== 'AbortError') await copy(page)
  }
}

const openInvitation = (page) => router.push(invitationEditorRoute({ lang: props.lang, design: page.design, eventId: page.eventId }))

const makeInvitation = (page) => run(async () => {
  const made = await saveTheDateService.toInvitation(page.id)
  replace(made)
  trackStep('std_to_invitation')
  await openInvitation(made)
})

const join = (page) => run(async () => {
  replace(await saveTheDateService.toInvitation(page.id, joined[page.id]))
  trackStep('std_to_invitation')
  emit('said', t('saveTheDate.joinedNow'))
})
</script>

<style src="./save-the-date.css"></style>
