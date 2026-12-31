<template>
  <div class="version" data-testid="invitation-version">
    <p>{{ [names, date, place].filter(Boolean).join(' · ') }}</p>
    <iframe v-if="open" :src="src" :title="t('approvals.kind.INVITATION')"></iframe>
    <button type="button" class="btn btn-ghost btn-sm" :aria-expanded="open" data-testid="invitation-open" @click="open = !open">{{ t(open ? 'approvals.hide' : 'approvals.openInvitation') }}</button>
  </div>
</template>

<script setup>
/** The invitation of one version, drawn by the page guests get. Nothing in it is sent or counted (AG-27). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { dayText } from '@/composables/useAdminNames'

const props = defineProps({
  content: { type: Object, required: true },
  /** The request, or 'draft' for the event as it is now. */
  approval: { type: String, required: true },
  /** The client's space; none for the agency and the couple. */
  space: { type: String, default: null },
})
const { t, locale } = useI18n()
const router = useRouter()
const open = ref(false)

const names = computed(() => {
  const { groom, bride } = props.content.event.coupleNames ?? {}
  return [bride, groom].filter(Boolean).join(' & ') || props.content.event.name
})
const date = computed(() => props.content.event.date && dayText(props.content.event.date, locale.value))
const place = computed(() => [props.content.location?.venueName, props.content.location?.address, props.content.location?.city].filter(Boolean).join(', '))
const src = computed(() => router.resolve({
  path: `/${locale.value}/invitations/${encodeURIComponent(props.content.invitationName.split('/').filter(Boolean).pop())}`,
  query: { preview: '1', embed: '1', eventId: props.content.event.id, approval: props.approval, ...(props.space && { space: props.space }) },
}).href)
</script>

<style scoped>
.version { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.version p { margin: 0; overflow-wrap: anywhere; }
.version iframe { width: 100%; max-width: 420px; height: min(720px, 80vh); justify-self: center; border: 1px solid var(--line, #ddd); border-radius: 18px; background: #fff; }
</style>
