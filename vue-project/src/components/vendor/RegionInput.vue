<template>
  <div class="regions" data-testid="regions">
    <ul v-if="places.length">
      <li v-for="place in places" :key="place">
        {{ place }}
        <button type="button" :aria-label="t('vendorRegions.remove', { place })" @click="set(places.filter((one) => one !== place))">×</button>
      </li>
    </ul>
    <input
      :id="inputId"
      v-model="typed"
      maxlength="40"
      :placeholder="t('vendorRegions.placeholder')"
      @keydown.enter.prevent="add"
      @keydown.,.prevent="add"
      @blur="add"
    />
  </div>
</template>

<script setup>
/** The towns a vendor works in, one by one; kept as "Куманово, Тетово" so the directory can find each (VD-07). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({ modelValue: { type: String, default: '' }, inputId: { type: String, default: undefined } })
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()

const MAX = 200
const typed = ref('')
const split = (text) => (text || '').split(',').map((one) => one.trim()).filter(Boolean)
const places = computed(() => split(props.modelValue))

function set(next) {
  const text = next.join(', ')
  if (text.length <= MAX) emit('update:modelValue', text)
}

function add() {
  const known = places.value.map((one) => one.toLowerCase())
  const fresh = split(typed.value).filter((one, i, all) => !known.includes(one.toLowerCase()) && all.indexOf(one) === i)
  typed.value = ''
  if (fresh.length) set([...places.value, ...fresh])
}
</script>

<style scoped>
.regions ul { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 6px; padding: 0; list-style: none; }
.regions li { display: inline-flex; align-items: center; gap: 4px; padding: 4px 4px 4px 10px; border-radius: 999px; background: var(--mist, #e9efe9); color: var(--ink); font-size: 13px; }
.regions li button { width: 28px; height: 28px; border: 0; border-radius: 50%; background: none; color: inherit; font-size: 16px; cursor: pointer; }
.regions input { box-sizing: border-box; width: 100%; min-height: 38px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
</style>
