<template>
  <section v-if="open.length" class="setup" aria-labelledby="setup-title" data-testid="setup-checklist">
    <h2 id="setup-title" class="setup__title">{{ t('setup.title') }}</h2>
    <p class="setup__progress">{{ t('setup.progress', { done: steps.length - open.length, total: steps.length }) }}</p>
    <ol class="setup__list">
      <li v-for="step in steps" :key="step.key" class="setup__step" :class="{ 'is-done': step.done }" :data-testid="`setup-${step.key}`">
        <span class="setup__mark" aria-hidden="true">{{ step.done ? '✓' : '' }}</span>
        <span class="setup__label">
          {{ t(`setup.steps.${step.key}`) }}
          <span v-if="step.done" class="sr-only">({{ t('setup.done') }})</span>
        </span>
        <a
          v-if="!step.done && step.section"
          class="btn btn-ghost btn-sm"
          :href="editorHref(step.section)"
          @click.prevent="openEditor(step.section)"
        >{{ t(`setup.actions.${step.key}`) }}</a>
        <router-link v-else-if="!step.done" class="btn btn-ghost btn-sm" :to="{ name: step.to, params: { lang } }">
          {{ t(`setup.actions.${step.key}`) }}
        </router-link>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useInvitationEditorLink } from '@/composables/useInvitationEditorLink'

/**
 * From a saved draft to guests answering, on the overview. Only things the
 * server knows are steps, so a tick is always true; the card goes away once
 * they are all done.
 */
const props = defineProps({
  hasDesign: { type: Boolean, default: false },
  hasDate: { type: Boolean, default: false },
  guests: { type: Number, default: 0 },
  published: { type: Boolean, default: false },
  answers: { type: Number, default: 0 },
})

const { t } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
// TD-06 §6: the date is the invitation's (its Info section) once there is one.
const { editorHref, openEditor } = useInvitationEditorLink()

const steps = computed(() => [
  { key: 'design', done: props.hasDesign, to: 'dashboard.invitations' },
  { key: 'date', done: props.hasDate, to: 'dashboard.settings', section: props.hasDesign ? 'info' : '' },
  { key: 'guests', done: props.guests > 0, to: 'dashboard.guests' },
  { key: 'publish', done: props.published, to: 'dashboard.packages' },
  // Nobody can tell whether a link was sent; an answer proves it was.
  ...(props.published ? [{ key: 'share', done: props.answers > 0, to: 'dashboard.invitation-links' }] : []),
])
const open = computed(() => steps.value.filter((step) => !step.done))
</script>

<style scoped>
.setup { margin-bottom: 20px; padding: 18px 22px; border: 1px solid var(--line, #d9d5ca); border-radius: 14px; background: var(--card, #fff); }
.setup__title { margin: 0; font-size: 18px; }
.setup__progress { margin: 2px 0 12px; color: var(--ink-2, #4b5a52); font-size: 14px; }
.setup__list { margin: 0; padding: 0; list-style: none; }
.setup__step { display: flex; align-items: center; gap: 12px; min-height: 48px; border-top: 1px solid var(--line, #e8e4da); }
.setup__label { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.is-done .setup__label { color: var(--ink-2, #4b5a52); }
.setup__mark { display: grid; place-items: center; flex: none; width: 22px; height: 22px; border: 1.5px solid var(--ink-3, #8a948e); border-radius: 50%; font-size: 13px; }
.is-done .setup__mark { border-color: var(--ivy, #1f4d3a); background: var(--ivy, #1f4d3a); color: var(--on-ivy); }
</style>
