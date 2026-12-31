<template>
  <section v-if="talks.length" class="card" data-testid="space-talks">
    <h2>{{ t('clientTalks.withAgency') }}<small v-if="unread"> · {{ t('clientTalks.unread', { n: unread }, unread) }}</small></h2>
    <TalkList :talks="talks" :opened="opened" @open="opened = $event">
      <TalkThread :talk-id="opened" :side="side" @seen="seen" @gone="load" />
    </TalkList>
  </section>
</template>

<script setup>
/** What the agency opened a conversation about with this person (AG-78). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import TalkList from '@/components/clientspace/TalkList.vue'
import TalkThread from '@/components/clientspace/TalkThread.vue'
import { spaceTalks } from '@/services/clientTalks.service'

const props = defineProps({ spaceId: { type: String, required: true } })
const { t } = useI18n()
const talks = ref([])
const opened = ref(null)
const side = computed(() => spaceTalks(props.spaceId))
const unread = computed(() => talks.value.filter((one) => one.unread).length)

watch(() => props.spaceId, load, { immediate: true })

/** The rest of the page stands without it. */
async function load() {
  const space = props.spaceId
  opened.value = null
  talks.value = []
  try {
    const all = (await side.value.all())?.data ?? []
    if (space === props.spaceId) talks.value = all
  } catch (failure) {
    console.warn('[talks]', failure)
  }
}

function seen(id) {
  const talk = talks.value.find((one) => one.id === id)
  if (talk) talk.unread = false
}
</script>

<style scoped>
.card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
.card h2 { margin: 0; font-size: 18px; }
.card h2 small { color: var(--ink-3); font-size: 14px; font-weight: 400; }
</style>
