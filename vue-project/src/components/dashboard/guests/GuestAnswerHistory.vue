<template>
  <details v-if="changes.length" class="history" data-testid="guest-history">
    <summary>{{ t('waitingReplies.history') }}</summary>
    <ol>
      <li v-for="(change, i) in changes" :key="i">
        <time :datetime="change.at">{{ when(change.at) }}</time>
        {{ answer(change.from) }} → <b>{{ answer(change.to) }}</b>
      </li>
    </ol>
  </details>
</template>

<script setup>
/** What the guest's answer was before, and who changed it (AG-12). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { waitingRepliesService } from '@/services/waitingReplies.service'
import { formatLocalDate } from '@/utils/localeDate'

const props = defineProps({ guestId: { type: String, default: '' } })
const { t, locale } = useI18n()
const changes = ref([])

watch(() => props.guestId, async (id) => {
  changes.value = []
  if (!id) return
  try {
    const found = await waitingRepliesService.history(id)
    if (id === props.guestId) changes.value = found
  } catch { /* the form works without it */ }
}, { immediate: true })

const when = (at) => formatLocalDate(at, locale.value, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Skopje' })

function answer({ status, source, people }) {
  const said = t(`waitingReplies.status.${status || 'PENDING'}`)
  const more = [people > 1 && t('waitingReplies.people', { n: people }), source && t(`guests.replySource.${source}`)].filter(Boolean)
  return more.length ? `${said} (${more.join(', ')})` : said
}
</script>

<style scoped>
.history { font-size: 14px; }
summary { min-height: 32px; cursor: pointer; }
ol { display: grid; gap: 6px; margin: 6px 0 0; padding-left: 18px; }
time { display: block; font-size: 13px; }
</style>
