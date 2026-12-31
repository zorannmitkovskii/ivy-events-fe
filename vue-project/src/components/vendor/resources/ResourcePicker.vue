<template>
  <ul class="picker" data-testid="resource-picker">
    <li v-for="one in choices" :key="one.resourceId">
      <label class="picker__tick">
        <input type="checkbox" :checked="!!of(one)" :data-testid="`pick-${one.resourceId}`" @change="toggle(one)" />
        <span><b>{{ one.name }}</b><small>{{ standing(one) }}</small></span>
      </label>
      <div v-if="of(one) && one.kind === 'EQUIPMENT'" class="picker__more">
        <label><span>{{ t('deals.form.quantity') }}</span><input type="number" min="1" :value="of(one).quantity" :data-testid="`quantity-${one.resourceId}`" @input="change(one, { quantity: Number($event.target.value) || 1 })" /></label>
        <label><span>{{ t('resources.takenFrom') }}</span><input type="datetime-local" :value="toLocalInput(of(one).from)" @change="change(one, { from: fromLocalInput($event.target.value) })" /></label>
        <label><span>{{ t('resources.dueBack') }}</span><input type="datetime-local" :value="toLocalInput(of(one).until)" @change="change(one, { until: fromLocalInput($event.target.value) })" /></label>
      </div>
      <div v-else-if="of(one) && one.layouts?.length" class="picker__more">
        <label><span>{{ t('resources.layout') }}</span>
          <select :value="of(one).layout ?? ''" @change="change(one, { layout: $event.target.value || null })">
            <option value="">—</option>
            <option v-for="layout in one.layouts" :key="layout.name" :value="layout.name">{{ layout.maxGuests ? `${layout.name} (${layout.maxGuests})` : layout.name }}</option>
          </select></label>
      </div>
    </li>
  </ul>
</template>

<script setup>
/** Who and what goes on a job, with what is free for it (VD-45). Taken ones may still be ticked; the server has the last word. */
import { useI18n } from 'vue-i18n'
import { usePlanWords } from '@/composables/usePlanWords'
import { fromLocalInput, toLocalInput } from '@/utils/localMoment'

defineProps({ choices: { type: Array, required: true } })
/** `[{ resourceId, quantity, layout, from, until }]` */
const picked = defineModel({ type: Array, required: true })

const { t } = useI18n()
const { problemText } = usePlanWords()

const of = (one) => picked.value.find((mine) => mine.resourceId === one.resourceId)

const standing = (one) => [
  t(`resources.one.${one.kind}`),
  one.left != null && t('resources.left', { n: one.left }),
  ...(one.problems?.length ? one.problems.map(problemText) : [one.left == null && t('resources.free')]),
].filter(Boolean).join(' · ')

function toggle(one) {
  picked.value = of(one) ? picked.value.filter((mine) => mine.resourceId !== one.resourceId)
    : [...picked.value, { resourceId: one.resourceId, quantity: one.kind === 'EQUIPMENT' ? 1 : null, layout: null, from: null, until: null }]
}

function change(one, what) {
  picked.value = picked.value.map((mine) => (mine.resourceId === one.resourceId ? { ...mine, ...what } : mine))
}
</script>

<style scoped>
.picker { margin: 0; padding: 0; list-style: none; }
.picker li { border-top: 1px solid var(--line); }
.picker .picker__tick { display: flex; flex-direction: row; align-items: center; gap: 10px; min-height: 48px; padding: 6px 0; }
.picker__tick input { flex: none; width: 18px; min-height: 18px; }
.picker__tick span { min-width: 0; overflow-wrap: anywhere; }
.picker small { display: block; color: var(--ink-2); font-size: 13px; }
.picker__more { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; padding: 0 0 10px 28px; }
.picker__more label { display: grid; gap: 4px; font-size: 13px; }
.picker__more input, .picker__more select { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
</style>
