<template>
  <section v-if="stale || typed.length" class="changed" data-testid="profile-changed">
    <template v-if="stale">
      <p role="alert">{{ t('profileChanged.stale') }}</p>
      <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="emit('reload')">{{ t('profileChanged.reload') }}</button>
    </template>
    <template v-else>
      <h3 ref="title" tabindex="-1">{{ t('profileChanged.compare') }}</h3>
      <p>{{ t('profileChanged.hint') }}</p>
      <ul>
        <li v-for="one in typed" :key="one.key" :data-field="one.key">
          <b>{{ one.label }}</b>
          <div><span>{{ t('profileChanged.now') }}</span>{{ one.theirs || '—' }}</div>
          <div><span>{{ t('profileChanged.mine') }}</span>{{ one.mine || '—' }}</div>
          <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('profileChanged.use')}: ${one.label}`" @click="emit('use', one.key)">{{ t('profileChanged.use') }}</button>
        </li>
      </ul>
      <button type="button" class="link-btn" @click="emit('dismiss')">{{ t('profileChanged.dismiss') }}</button>
    </template>
  </section>
</template>

<script setup>
/** Somebody saved this profile from another window: take their version, with what was typed here beside it (VST-01). */
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  stale: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  /** `{ key, label, theirs, mine }`, as words */
  typed: { type: Array, default: () => [] },
})
const emit = defineEmits(['reload', 'use', 'dismiss'])
const { t } = useI18n()
const title = ref(null)

watch(() => props.stale, async (now) => {
  if (now) return
  await nextTick()
  title.value?.focus()
})
</script>

<style scoped>
.changed { margin: 14px 0; padding: 14px; border: 1px solid var(--gold); border-radius: 10px; background: var(--card); color: var(--ink); }
.changed p { margin: 0 0 10px; font-size: 14px; }
h3 { margin: 0 0 4px; font-size: 15px; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 14px; padding: 10px 0; border-top: 1px solid var(--line); font-size: 14px; }
li b, li .btn { grid-column: 1 / -1; justify-self: start; }
li div { white-space: pre-line; overflow-wrap: anywhere; }
li span { display: block; font-size: 12px; color: var(--ink-3); }
.link-btn { min-height: 32px; padding: 0; border: 0; background: none; color: var(--ivy); cursor: pointer; font: inherit; font-size: 14px; text-decoration: underline; }
@media (max-width: 560px) { li { grid-template-columns: 1fr; } }
</style>
