<template>
  <div class="tools">
    <div class="tool-tabs" role="tablist" :aria-label="$t('home.planner.tablistLabel')">
      <button
        v-for="tab in TABS"
        :id="`t-${tab}`"
        :key="tab"
        type="button"
        role="tab"
        :aria-selected="active === tab"
        :aria-controls="`p-${tab}`"
        :tabindex="active === tab ? 0 : -1"
        @click="active = tab"
        @keydown="onKeydown"
      >{{ $t(`home.planner.tabs.${tab}.title`) }}</button>
    </div>

    <div :id="`p-${active}`" class="panel-wrap" role="tabpanel" :aria-labelledby="`t-${active}`">
      <slot v-if="active === 'guests'" />

      <SeatingDemo v-else-if="active === 'tables'" />

      <div v-else-if="active === 'budget'" class="budget">
        <p class="note first">{{ $t('home.planner.budget.summary', { percent: SPENT }) }}</p>
        <div class="bar"><i :style="{ width: `${SPENT}%` }"></i></div>
        <div v-for="line in sampleBudget" :key="line.row" class="line">
          <span>{{ $t(`home.planner.budget.rows.${line.row}`) }}</span>
          <b>{{ $t(`home.planner.budget.state.${line.state}`) }}</b>
        </div>
      </div>

      <template v-else>
        <div class="gallery">
          <GalleryTile v-for="n in 8" :key="n" :index="n - 1" :alt="$t('home.planner.gallery.photoAlt')" />
        </div>
        <p class="note">{{ $t('home.planner.gallery.privateLink') }} · {{ $t('home.planner.gallery.youApprove') }}</p>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import GalleryTile from '@/components/landingPage/GalleryTile.vue'
import SeatingDemo from '@/components/landingPage/SeatingDemo.vue'

/**
 * What the organiser has besides the answers: tables to try, budget, photos.
 * Samples, not anybody's event; the answers themselves are the page's own
 * (the slot).
 */
const TABS = ['guests', 'tables', 'budget', 'gallery']
const props = defineProps({ start: { type: String, default: 'guests' } })
const active = ref(props.start)
watch(() => props.start, (tab) => { active.value = tab })

const SPENT = 68
const sampleBudget = [
  { row: 'venue', state: 'deposit' },
  { row: 'photographer', state: 'agreed' },
  { row: 'music', state: 'awaitingQuote' },
  { row: 'decor', state: 'open' },
]

/** Arrow keys move between tabs, as `role="tablist"` promises. */
function onKeydown(event) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
  if (!step) return
  event.preventDefault()
  const tabs = event.currentTarget.parentElement.children
  active.value = TABS[(TABS.indexOf(active.value) + step + TABS.length) % TABS.length]
  tabs[TABS.indexOf(active.value)]?.focus()
}
</script>

<style scoped>
.tool-tabs {display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;margin-bottom:12px}
.tool-tabs button {flex:none;min-height:44px;padding:0 14px;border:0;border-bottom:2px solid transparent;background:none;font-size:15px;color:var(--ink-2)}
.tool-tabs button[aria-selected='true'] {border-color:var(--ivy);color:var(--ink);font-weight:600}
.ivy-site .panel-wrap {min-height:360px}
.note {margin-top:16px;font-size:15px;color:var(--ink-2)}
.note.first {margin:0 0 6px}
@media (max-width:760px) {
  .ivy-site .panel-wrap {padding:16px}
}
</style>
