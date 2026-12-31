<template>
  <section v-if="papers.length" class="pack" data-testid="day-pack">
    <h2>{{ t('dayPack.title') }}</h2>
    <p>{{ t('dayPack.hint') }}</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <ul>
      <li v-for="paper in papers" :key="paper.kind" data-testid="day-paper">
        <div>
          <b>{{ t(`dayPack.kind.${paper.kind}`) }}</b>
          <small>{{ t(`dayPack.what.${paper.kind}`) }}</small>
          <small v-if="paper.version" :class="{ old: paper.outdated }">{{ t('dayPack.last', { n: paper.version, at: momentText(paper.madeAt, locale) }) }}<template v-if="paper.outdated"> · {{ t('dayPack.outdated') }}</template></small>
        </div>
        <button type="button" :disabled="Boolean(busy)" :data-testid="`take-${paper.kind}`" @click="take(paper)">{{ t(paper.outdated ? 'dayPack.takeNew' : 'dayPack.take') }}</button>
      </li>
    </ul>
  </section>
</template>

<script setup>
/** The day's papers: one for whom, and whether the last one taken still holds (AG-107). */
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'
import { dayPackService } from '@/services/dayPack.service'

const props = defineProps({
  eventId: { type: String, required: true },
  /** Changes when the programme on the page does, so its paper is checked again. */
  changes: { type: [Array, Object], default: null },
})
const { t, locale } = useI18n()
const papers = ref([])
const busy = ref('')
const error = ref('')

onMounted(load)
watch(() => props.changes, load)

/** The programme stands without it. */
async function load() {
  try {
    papers.value = (await dayPackService.states(props.eventId))?.data ?? []
  } catch (failure) {
    console.warn('[day pack]', failure)
  }
}

async function take(paper) {
  busy.value = paper.kind
  error.value = ''
  try {
    saveBlob(await dayPackService.take(props.eventId, paper.kind), `${t(`dayPack.kind.${paper.kind}`)}.pdf`)
    await load()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.pack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin-top: 24px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
.pack h2, .pack p { margin: 0; }
.pack h2 { font-size: 18px; }
.pack p, .pack small { color: var(--ink-3); font-size: 14px; }
.pack p.err { color: var(--error); font-weight: 600; }
.pack ul { display: grid; margin: 0; padding: 0; list-style: none; }
.pack li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 0; border-top: 1px solid var(--line, #ddd); }
.pack li > div { flex: 1 1 220px; min-width: 0; }
.pack small { display: block; }
.pack small.old { color: var(--error); font-weight: 600; }
.pack button { min-height: 44px; padding: 4px 18px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.pack button:disabled { opacity: 0.6; cursor: default; }
@media print { .pack { display: none; } }
</style>
